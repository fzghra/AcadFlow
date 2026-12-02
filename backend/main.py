from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import os
import uuid
from fastapi import FastAPI, Depends, File, Form, Header, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from database import engine, get_db
from email_service import send_reset_code_email
import models, schemas

# Tabloları oluştur
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="AcadFlow API")

# Frontend'in backend'e istek atabilmesi için CORS ayarı
app.add_middleware(
	CORSMiddleware,
	allow_origins=["*"],
	allow_credentials=True,
	allow_methods=["*"],
	allow_headers=["*"],
)


def utc_now():
	return datetime.now(timezone.utc).replace(tzinfo=None)


def hash_value(value: str) -> str:
	return hashlib.sha256(value.encode()).hexdigest()


def get_current_user(
	x_user_id: int = Header(..., description="Giriş yapan kullanıcının ID'si"),
	db: Session = Depends(get_db),
) -> models.User:
	user = db.query(models.User).filter(models.User.id == x_user_id).first()
	if not user:
		raise HTTPException(status_code=401, detail="Geçersiz kullanıcı kimliği (X-User-Id).")
	if not user.is_active:
		raise HTTPException(status_code=403, detail="Hesap pasif durumda.")
	return user


def get_membership(project_id: int, user_id: int, db: Session) -> models.ProjectMember | None:
	return (
		db.query(models.ProjectMember)
		.filter(
			models.ProjectMember.project_id == project_id,
			models.ProjectMember.user_id == user_id,
		)
		.first()
	)


@app.get("/health")
def health_check():
	return {"status": "ok", "database": "connected"}


# --- KULLANICI & HESAP ENDPOINT'LERİ ---

@app.post("/api/accounts/register", response_model=schemas.UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
	existing_user = db.query(models.User).filter(models.User.email == user.email).first()
	if existing_user:
		raise HTTPException(status_code=400, detail="Bu e-posta adresi zaten kayıtlı.")

	new_user = models.User(
		full_name=user.full_name,
		email=user.email,
		hashed_password=hash_value(user.password),
		role=user.role,
	)
	db.add(new_user)
	db.commit()
	db.refresh(new_user)
	return new_user


@app.post("/api/accounts/login", response_model=schemas.UserResponse)
def login_user(credentials: schemas.UserLogin, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.email == credentials.email).first()
	if not user or user.hashed_password != hash_value(credentials.password):
		raise HTTPException(status_code=401, detail="E-posta veya parola hatalı.")
	if not user.is_active:
		raise HTTPException(status_code=403, detail="Hesap pasif durumda.")
	return user


@app.get("/api/accounts/{user_id}", response_model=schemas.UserResponse)
def get_user(user_id: int, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.id == user_id).first()
	if not user:
		raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")
	return user


@app.put("/api/accounts/{user_id}", response_model=schemas.UserResponse)
def update_user_profile(user_id: int, payload: schemas.UserUpdate, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.id == user_id).first()
	if not user:
		raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")

	user.full_name = payload.full_name.strip()
	db.commit()
	db.refresh(user)
	return user


@app.post("/api/accounts/forgot-password")
def forgot_password(request: schemas.ForgotPasswordRequest, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.email == request.email).first()
	if not user:
		raise HTTPException(status_code=404, detail="Bu e-posta adresine ait hesap bulunamadı.")

	db.query(models.PasswordResetCode).filter(
		models.PasswordResetCode.user_id == user.id,
		models.PasswordResetCode.used == False,
	).update({"used": True})

	raw_code = str(secrets.randbelow(900000) + 100000)
	reset_entry = models.PasswordResetCode(
		user_id=user.id,
		code_hash=hash_value(raw_code),
		expires_at=utc_now() + timedelta(minutes=15),
		used=False,
	)
	db.add(reset_entry)
	db.commit()

	delivery_info = send_reset_code_email(to_email=user.email, reset_code=raw_code)

	response = {
		"message": "Şifre sıfırlama doğrulama kodu kayıtlı e-posta adresinize gönderildi.",
		"email": user.email,
		"delivery": delivery_info["delivery"],
	}
	if delivery_info["delivery"] == "console_dev":
		response["reset_code"] = raw_code

	return response


@app.post("/api/accounts/reset-password")
def reset_password(request: schemas.ResetPasswordRequest, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.email == request.email).first()
	if not user:
		raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")

	code_hash = hash_value(request.reset_code.strip())
	reset_entry = (
		db.query(models.PasswordResetCode)
		.filter(
			models.PasswordResetCode.user_id == user.id,
			models.PasswordResetCode.code_hash == code_hash,
			models.PasswordResetCode.used == False,
		)
		.order_by(models.PasswordResetCode.created_at.desc())
		.first()
	)

	if not reset_entry or reset_entry.expires_at < utc_now():
		raise HTTPException(status_code=400, detail="Geçersiz veya süresi dolmuş sıfırlama kodu.")

	user.hashed_password = hash_value(request.new_password)
	reset_entry.used = True
	db.commit()

	return {"message": "Şifreniz başarıyla güncellendi."}


# --- PROJE, ÜYELİK VE DAVET ENDPOINT'LERİ (FAZ 3) ---

@app.post("/api/projects", response_model=schemas.ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
	payload: schemas.ProjectCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	new_project = models.Project(
		**payload.model_dump(),
		owner_id=current_user.id,
	)
	db.add(new_project)
	db.flush()

	owner_member = models.ProjectMember(
		project_id=new_project.id,
		user_id=current_user.id,
		role="owner",
	)
	db.add(owner_member)
	db.commit()
	db.refresh(new_project)
	return new_project


@app.get("/api/projects", response_model=list[schemas.ProjectResponse])
def list_my_projects(
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	projects = (
		db.query(models.Project)
		.join(models.ProjectMember, models.Project.id == models.ProjectMember.project_id)
		.filter(models.ProjectMember.user_id == current_user.id)
		.order_by(models.Project.created_at.desc())
		.all()
	)
	return projects


@app.get("/api/projects/{project_id}", response_model=schemas.ProjectDetailResponse)
def get_project_detail(
	project_id: int,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	project = db.query(models.Project).filter(models.Project.id == project_id).first()
	if not project:
		raise HTTPException(status_code=404, detail="Proje bulunamadı.")

	membership = get_membership(project_id, current_user.id, db)
	if not membership:
		raise HTTPException(status_code=403, detail="Bu projeyi görüntüleme yetkiniz yok.")

	members_data = [
		schemas.ProjectMemberResponse(
			user_id=m.user.id,
			full_name=m.user.full_name,
			email=m.user.email,
			role=m.role,
			joined_at=m.joined_at,
		)
		for m in project.members
	]

	return schemas.ProjectDetailResponse(
		id=project.id,
		title=project.title,
		project_type=project.project_type,
		description=project.description,
		objectives=project.objectives,
		start_date=project.start_date,
		end_date=project.end_date,
		owner_id=project.owner_id,
		created_at=project.created_at,
		members=members_data,
	)


@app.post("/api/projects/{project_id}/invitations", response_model=schemas.InvitationResponse, status_code=status.HTTP_201_CREATED)
def invite_member_to_project(
	project_id: int,
	payload: schemas.InvitationCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	project = db.query(models.Project).filter(models.Project.id == project_id).first()
	if not project:
		raise HTTPException(status_code=404, detail="Proje bulunamadı.")

	membership = get_membership(project_id, current_user.id, db)
	if not membership or membership.role != "owner":
		raise HTTPException(status_code=403, detail="Sadece proje sahibi (owner) üye davet edebilir.")

	target_email = payload.invitee_email.lower().strip()
	if target_email == current_user.email.lower():
		raise HTTPException(status_code=400, detail="Kendinizi projeye davet edemezsiniz.")

	existing_user = db.query(models.User).filter(models.User.email == target_email).first()
	if existing_user and get_membership(project_id, existing_user.id, db):
		raise HTTPException(status_code=400, detail="Bu kullanıcı zaten projenin üyesi.")

	existing_invite = (
		db.query(models.ProjectInvitation)
		.filter(
			models.ProjectInvitation.project_id == project_id,
			models.ProjectInvitation.invitee_email == target_email,
			models.ProjectInvitation.status == "pending",
		)
		.first()
	)
	if existing_invite:
		raise HTTPException(status_code=400, detail="Bu e-posta adresine gönderilmiş bekleyen bir davet zaten var.")

	invitation = models.ProjectInvitation(
		project_id=project_id,
		inviter_id=current_user.id,
		invitee_email=target_email,
		role=payload.role,
		status="pending",
	)
	db.add(invitation)
	db.commit()
	db.refresh(invitation)

	return schemas.InvitationResponse(
		id=invitation.id,
		project_id=invitation.project_id,
		project_title=project.title,
		inviter_id=invitation.inviter_id,
		invitee_email=invitation.invitee_email,
		role=invitation.role,
		status=invitation.status,
		created_at=invitation.created_at,
	)


@app.get("/api/invitations/me", response_model=list[schemas.InvitationResponse])
def list_my_invitations(
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	invitations = (
		db.query(models.ProjectInvitation)
		.filter(
			models.ProjectInvitation.invitee_email == current_user.email.lower(),
			models.ProjectInvitation.status == "pending",
		)
		.order_by(models.ProjectInvitation.created_at.desc())
		.all()
	)
	return [
		schemas.InvitationResponse(
			id=inv.id,
			project_id=inv.project_id,
			project_title=inv.project.title,
			inviter_id=inv.inviter_id,
			invitee_email=inv.invitee_email,
			role=inv.role,
			status=inv.status,
			created_at=inv.created_at,
		)
		for inv in invitations
	]


@app.post("/api/invitations/{invitation_id}/respond")
def respond_to_invitation(
	invitation_id: int,
	payload: schemas.InvitationRespond,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	invitation = db.query(models.ProjectInvitation).filter(models.ProjectInvitation.id == invitation_id).first()
	if not invitation:
		raise HTTPException(status_code=404, detail="Davet bulunamadı.")

	if invitation.invitee_email.lower() != current_user.email.lower():
		raise HTTPException(status_code=403, detail="Bu davete yanıt verme yetkiniz yok.")

	if invitation.status != "pending":
		raise HTTPException(status_code=400, detail="Bu davet daha önce yanıtlanmış.")

	if payload.action == "reject":
		invitation.status = "rejected"
		db.commit()
		return {"message": "Proje daveti reddedildi.", "status": "rejected"}

	invitation.status = "accepted"
	if not get_membership(invitation.project_id, current_user.id, db):
		new_member = models.ProjectMember(
			project_id=invitation.project_id,
			user_id=current_user.id,
			role=invitation.role,
		)
		db.add(new_member)

	db.commit()
	return {"message": "Proje daveti kabul edildi.", "status": "accepted", "project_id": invitation.project_id}


@app.get("/api/projects/{project_id}/members", response_model=list[schemas.ProjectMemberResponse])
def list_project_members(
	project_id: int,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	project = db.query(models.Project).filter(models.Project.id == project_id).first()
	if not project:
		raise HTTPException(status_code=404, detail="Proje bulunamadı.")

	if not get_membership(project_id, current_user.id, db):
		raise HTTPException(status_code=403, detail="Bu projenin üyelerini görüntüleme yetkiniz yok.")

	return [
		schemas.ProjectMemberResponse(
			user_id=m.user.id,
			full_name=m.user.full_name,
			email=m.user.email,
			role=m.role,
			joined_at=m.joined_at,
		)
		for m in project.members
	]


# ==============================================================================
# FAZ 4: GÖREV, ALT GÖREV, KONTROL LİSTESİ, BAĞIMLILIK VE KANBAN (İŞ KURALLARI)
# ==============================================================================

# Görev Durum Geçiş Tablosu (State Machine)
# Görev dağılımı belgesindeki sınır gereği: Hangi durumdan hangi durumlara geçilebileceğini tanımlar.
# Örneğin "todo" aşamasındaki bir görev doğrudan "approved" (onaylandı) yapılamaz.
ALLOWED_TASK_TRANSITIONS: dict[str, set[str]] = {
	"todo": {"in_progress"},
	"in_progress": {"todo", "in_review"},
	"in_review": {"in_progress", "revision_requested", "approved"},
	"revision_requested": {"in_progress", "in_review"},
	"approved": {"revision_requested"},
}


def get_project_and_verify_member(
	project_id: int, user_id: int, db: Session
) -> tuple[models.Project, models.ProjectMember]:
	"""
	Projenin varlığını ve isteği yapan kullanıcının bu projeye üye olduğunu doğrular.
	Yetkisiz erişimleri merkezi olarak 403/404 hatalarıyla engeller.
	"""
	project = db.query(models.Project).filter(models.Project.id == project_id).first()
	if not project:
		raise HTTPException(status_code=404, detail="Proje bulunamadı.")

	membership = get_membership(project_id, user_id, db)
	if not membership:
		raise HTTPException(status_code=403, detail="Bu projenin görevlerine erişim yetkiniz yok.")

	return project, membership


def get_task_and_verify_member(
	task_id: int, user_id: int, db: Session
) -> tuple[models.Task, models.ProjectMember]:
	"""Görevi veritabanından getirir ve kullanıcının ilgili projenin üyesi olduğunu doğrular."""
	task = db.query(models.Task).filter(models.Task.id == task_id).first()
	if not task:
		raise HTTPException(status_code=404, detail="Görev bulunamadı.")

	membership = get_membership(task.project_id, user_id, db)
	if not membership:
		raise HTTPException(status_code=403, detail="Bu göreve erişim yetkiniz yok.")

	return task, membership


def has_dependency_cycle(start_task_id: int, target_depends_on_id: int, db: Session) -> bool:
	"""
	Görev bağımlılıklarında döngü (cycle) oluşup oluşmadığını Derinlik Öncelikli Arama (DFS) ile kontrol eder.
	Kural: 'start_task_id', 'target_depends_on_id' görevine bağımlı kılınmak isteniyor.
	Eğer 'target_depends_on_id' görevinden başlayarak mevcut bağımlılıklar takip edildiğinde
	tekrar 'start_task_id' görevine ulaşılabiliyorsa döngü (A -> B -> A) var demektir.
	"""
	if start_task_id == target_depends_on_id:
		return True

	visited: set[int] = set()
	stack: list[int] = [target_depends_on_id]

	while stack:
		current_id = stack.pop()
		if current_id == start_task_id:
			return True
		if current_id in visited:
			continue
		visited.add(current_id)

		# Mevcut görevin bağımlı olduğu tüm üst önkoşul görevlerini yığına ekle
		prereqs = (
			db.query(models.TaskDependency.depends_on_task_id)
			.filter(models.TaskDependency.task_id == current_id)
			.all()
		)
		for (prereq_id,) in prereqs:
			if prereq_id not in visited:
				stack.append(prereq_id)

	return False


def build_task_response(task: models.Task) -> schemas.TaskResponse:
	"""SQLAlchemy Task nesnesini kontrol listesi ilerleme oranıyla birlikte API yanıtına dönüştürür."""
	total_items = len(task.checklist_items)
	completed_items = sum(1 for item in task.checklist_items if item.is_completed)

	return schemas.TaskResponse(
		id=task.id,
		project_id=task.project_id,
		parent_task_id=task.parent_task_id,
		title=task.title,
		description=task.description,
		expected_output=task.expected_output,
		status=task.status,
		priority=task.priority,
		due_date=task.due_date,
		assignee_id=task.assignee_id,
		assignee_name=task.assignee.full_name if task.assignee else None,
		created_by=task.created_by,
		created_at=task.created_at,
		updated_at=task.updated_at,
		checklist_progress=f"{completed_items}/{total_items}",
	)


# --- GÖREV OLUŞTURMA, LİSTELEME VE KANBAN ENDPOINT'LERİ ---

@app.post("/api/projects/{project_id}/tasks", response_model=schemas.TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
	project_id: int,
	payload: schemas.TaskCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""
	Projeye yeni bir görev veya alt görev ekler.
	Uygulanan İş Kuralları:
	1. Viewer (salt okunur) rolündeki üyeler görev oluşturamaz.
	2. Sorumlu kişi (assignee_id) belirtilmişse mutlaka bu projenin üyesi olmalıdır.
	3. Alt görev (parent_task_id) belirtilmişse ana görev mutlaka aynı projeye ait olmalıdır.
	"""
	_, membership = get_project_and_verify_member(project_id, current_user.id, db)
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici (viewer) rolündeki üyeler görev oluşturamaz.")

	# Kural 1: Proje dışından birine görev atanamaz
	if payload.assignee_id is not None:
		assignee_membership = get_membership(project_id, payload.assignee_id, db)
		if not assignee_membership:
			raise HTTPException(
				status_code=400,
				detail="Atanmak istenen kullanıcı bu projenin üyesi değil.",
			)

	# Kural 2: Alt görev başka bir projedeki ana göreve bağlanamaz
	if payload.parent_task_id is not None:
		parent_task = db.query(models.Task).filter(models.Task.id == payload.parent_task_id).first()
		if not parent_task:
			raise HTTPException(status_code=404, detail="Belirtilen üst görev bulunamadı.")
		if parent_task.project_id != project_id:
			raise HTTPException(
				status_code=400,
				detail="Alt görev farklı bir projedeki göreve bağlanamaz.",
			)

	new_task = models.Task(
		project_id=project_id,
		parent_task_id=payload.parent_task_id,
		title=payload.title.strip(),
		description=payload.description,
		expected_output=payload.expected_output,
		priority=payload.priority,
		due_date=payload.due_date,
		assignee_id=payload.assignee_id,
		created_by=current_user.id,
		status="todo",
	)
	db.add(new_task)
	db.commit()
	db.refresh(new_task)
	return build_task_response(new_task)


@app.get("/api/projects/{project_id}/tasks", response_model=list[schemas.TaskResponse])
def list_project_tasks(
	project_id: int,
	status_filter: str | None = None,
	assignee_id: int | None = None,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Projedeki görevleri listeler; isteğe bağlı olarak durum veya sorumlu kişiye göre filtreler."""
	get_project_and_verify_member(project_id, current_user.id, db)

	query = db.query(models.Task).filter(models.Task.project_id == project_id)
	if status_filter:
		query = query.filter(models.Task.status == status_filter)
	if assignee_id is not None:
		query = query.filter(models.Task.assignee_id == assignee_id)

	tasks = query.order_by(models.Task.created_at.desc()).all()
	return [build_task_response(t) for t in tasks]


@app.get("/api/projects/{project_id}/kanban", response_model=schemas.KanbanBoardResponse)
def get_project_kanban_board(
	project_id: int,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""
	Web panelindeki Kanban panosu için projedeki görevleri 5 iş akışı sütununa
	(todo, in_progress, in_review, revision_requested, approved) ayrılmış şekilde döndürür.
	"""
	get_project_and_verify_member(project_id, current_user.id, db)
	tasks = (
		db.query(models.Task)
		.filter(models.Task.project_id == project_id)
		.order_by(models.Task.created_at.asc())
		.all()
	)

	board = {
		"todo": [],
		"in_progress": [],
		"in_review": [],
		"revision_requested": [],
		"approved": [],
	}
	for t in tasks:
		if t.status in board:
			board[t.status].append(build_task_response(t))

	return schemas.KanbanBoardResponse(project_id=project_id, **board)


@app.get("/api/tasks/{task_id}", response_model=schemas.TaskDetailResponse)
def get_task_detail(
	task_id: int,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Tek bir görevin detaylarını, alt görevlerini, kontrol listesini, bağımlılıklarını ve yorumlarını getirir."""
	task, _ = get_task_and_verify_member(task_id, current_user.id, db)
	base_data = build_task_response(task).model_dump()

	# Bağımlı olunan önkoşul görevleri sorgula
	dep_rows = (
		db.query(models.TaskDependency)
		.filter(models.TaskDependency.task_id == task.id)
		.all()
	)
	dependencies = [
		schemas.TaskDependencyResponse(
			id=d.id,
			task_id=d.task_id,
			depends_on_task_id=d.depends_on_task_id,
			depends_on_task_title=d.depends_on_task.title,
			depends_on_task_status=d.depends_on_task.status,
			created_at=d.created_at,
		)
		for d in dep_rows
	]

	subtasks = [
		schemas.SubtaskSummaryResponse(
			id=st.id,
			title=st.title,
			status=st.status,
			priority=st.priority,
			assignee_id=st.assignee_id,
			due_date=st.due_date,
		)
		for st in task.subtasks
	]

	comments = [
		schemas.TaskCommentResponse(
			id=c.id,
			task_id=c.task_id,
			user_id=c.user_id,
			author_name=c.author.full_name,
			content=c.content,
			created_at=c.created_at,
		)
		for c in task.comments
	]

	return schemas.TaskDetailResponse(
		**base_data,
		subtasks=subtasks,
		checklist_items=task.checklist_items,
		dependencies=dependencies,
		comments=comments,
	)


@app.put("/api/tasks/{task_id}", response_model=schemas.TaskResponse)
def update_task(
	task_id: int,
	payload: schemas.TaskUpdate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Görevin başlık, açıklama, öncelik, teslim tarihi veya sorumlu üye bilgilerini günceller."""
	task, membership = get_task_and_verify_member(task_id, current_user.id, db)
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici rolündeki üyeler görevi düzenleyemez.")

	update_data = payload.model_dump(exclude_unset=True)

	# Sorumlu kişi değiştiriliyorsa yeni kişinin de proje üyesi olduğu doğrulanır
	if "assignee_id" in update_data and update_data["assignee_id"] is not None:
		if not get_membership(task.project_id, update_data["assignee_id"], db):
			raise HTTPException(
				status_code=400,
				detail="Atanmak istenen kullanıcı bu projenin üyesi değil.",
			)

	for field, value in update_data.items():
		setattr(task, field, value.strip() if isinstance(value, str) else value)

	db.commit()
	db.refresh(task)
	return build_task_response(task)


@app.patch("/api/tasks/{task_id}/status", response_model=schemas.TaskResponse)
def transition_task_status(
	task_id: int,
	payload: schemas.TaskStatusUpdate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""
	Görevin durumunu iş akışı kurallarına göre günceller (State Transition).
	İş Kuralları:
	1. Yalnızca ALLOWED_TASK_TRANSITIONS tablosunda tanımlı geçerli geçişlere izin verilir.
	2. Görev 'in_progress' veya 'in_review' aşamasına geçiriliyorsa önkoşul (bağımlı)
	   görevlerin tamamlanmış ('approved') olması kontrol edilir.
	"""
	task, membership = get_task_and_verify_member(task_id, current_user.id, db)
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici rolündeki üyeler görev durumunu değiştiremez.")

	new_status = payload.status
	if new_status in {"approved", "revision_requested"} and membership.role != "owner":
		raise HTTPException(
			status_code=403,
			detail="Yalnızca proje sahibi (owner) onay veya revizyon kararı verebilir.",
		)
	if new_status == task.status:
		return build_task_response(task)

	allowed_next = ALLOWED_TASK_TRANSITIONS.get(task.status, set())
	if new_status not in allowed_next:
		raise HTTPException(
			status_code=400,
			detail=f"Geçersiz durum geçişi: '{task.status}' durumundan '{new_status}' durumuna doğrudan geçilemez.",
		)

	# Önkoşul görevler bitmeden görevin başlatılmasını veya onaya gönderilmesini engelle
	if new_status in {"in_progress", "in_review"}:
		incomplete_deps = (
			db.query(models.TaskDependency)
			.join(models.Task, models.TaskDependency.depends_on_task_id == models.Task.id)
			.filter(
				models.TaskDependency.task_id == task.id,
				models.Task.status != "approved",
			)
			.all()
		)
		if incomplete_deps:
			blocking_titles = ", ".join(d.depends_on_task.title for d in incomplete_deps)
			raise HTTPException(
				status_code=400,
				detail=f"Önkoşul görevler henüz onaylanmadı: {blocking_titles}",
			)

	task.status = new_status
	db.commit()
	db.refresh(task)
	return build_task_response(task)


# --- KONTROL LİSTESİ (CHECKLIST) ENDPOINT'LERİ ---

@app.post("/api/tasks/{task_id}/checklist", response_model=schemas.ChecklistItemResponse, status_code=status.HTTP_201_CREATED)
def add_checklist_item(
	task_id: int,
	payload: schemas.ChecklistItemCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Göreve yeni bir kontrol listesi (alt adım) maddesi ekler."""
	task, membership = get_task_and_verify_member(task_id, current_user.id, db)
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici rolündeki üyeler kontrol listesi düzenleyemez.")

	item = models.TaskChecklistItem(task_id=task.id, content=payload.content.strip())
	db.add(item)
	db.commit()
	db.refresh(item)
	return item


@app.patch("/api/checklist/{item_id}", response_model=schemas.ChecklistItemResponse)
def update_checklist_item(
	item_id: int,
	payload: schemas.ChecklistItemUpdate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Kontrol listesi maddesini tamamlandı olarak işaretler veya metnini günceller."""
	item = db.query(models.TaskChecklistItem).filter(models.TaskChecklistItem.id == item_id).first()
	if not item:
		raise HTTPException(status_code=404, detail="Kontrol listesi maddesi bulunamadı.")

	_, membership = get_task_and_verify_member(item.task_id, current_user.id, db)
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici rolündeki üyeler kontrol listesi düzenleyemez.")

	if payload.content is not None:
		item.content = payload.content.strip()
	if payload.is_completed is not None:
		item.is_completed = payload.is_completed

	db.commit()
	db.refresh(item)
	return item


# --- GÖREV BAĞIMLILIKLARI (DEPENDENCIES) ENDPOINT'LERİ ---

@app.post("/api/tasks/{task_id}/dependencies", response_model=schemas.TaskDependencyResponse, status_code=status.HTTP_201_CREATED)
def add_task_dependency(
	task_id: int,
	payload: schemas.TaskDependencyCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""
	Bir göreve önkoşul görevi bağlar.
	Uygulanan İş Kuralları:
	1. İki görev aynı projeye ait olmalıdır.
	2. Aynı bağımlılık mükerrer olarak eklenemez.
	3. Döngüsel bağımlılık (A -> B ve B -> A) DFS algoritması ile tespit edilip reddedilir.
	"""
	task, membership = get_task_and_verify_member(task_id, current_user.id, db)
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici rolündeki üyeler bağımlılık tanımlayamaz.")

	prereq_task = db.query(models.Task).filter(models.Task.id == payload.depends_on_task_id).first()
	if not prereq_task:
		raise HTTPException(status_code=404, detail="Önkoşul olarak seçilen görev bulunamadı.")

	if prereq_task.project_id != task.project_id:
		raise HTTPException(
			status_code=400,
			detail="Farklı projelerdeki görevler arasında bağımlılık kurulamaz.",
		)

	existing_dep = (
		db.query(models.TaskDependency)
		.filter(
			models.TaskDependency.task_id == task.id,
			models.TaskDependency.depends_on_task_id == prereq_task.id,
		)
		.first()
	)
	if existing_dep:
		raise HTTPException(status_code=400, detail="Bu bağımlılık zaten tanımlanmış.")

	# Kural 3: Döngüsel bağımlılık kontrolü (Faz 4 kabul kriteri)
	if has_dependency_cycle(task.id, prereq_task.id, db):
		raise HTTPException(
			status_code=400,
			detail="Döngüsel bağımlılık tespit edildi: Görevler birbirini kilitleyecek şekilde bağlanamaz.",
		)

	dep = models.TaskDependency(task_id=task.id, depends_on_task_id=prereq_task.id)
	db.add(dep)
	db.commit()
	db.refresh(dep)

	return schemas.TaskDependencyResponse(
		id=dep.id,
		task_id=dep.task_id,
		depends_on_task_id=dep.depends_on_task_id,
		depends_on_task_title=prereq_task.title,
		depends_on_task_status=prereq_task.status,
		created_at=dep.created_at,
	)


# --- GÖREV YORUMLARI (COMMENTS) ENDPOINT'LERİ ---

@app.post("/api/tasks/{task_id}/comments", response_model=schemas.TaskCommentResponse, status_code=status.HTTP_201_CREATED)
def add_task_comment(
	task_id: int,
	payload: schemas.TaskCommentCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Proje üyelerinin görev altına yorum eklemesini sağlar."""
	task, _ = get_task_and_verify_member(task_id, current_user.id, db)

	comment = models.TaskComment(
		task_id=task.id,
		user_id=current_user.id,
		content=payload.content.strip(),
	)
	db.add(comment)
	db.commit()
	db.refresh(comment)

	return schemas.TaskCommentResponse(
		id=comment.id,
		task_id=comment.task_id,
		user_id=comment.user_id,
		author_name=current_user.full_name,
		content=comment.content,
		created_at=comment.created_at,
	)
# ============================================================================
# FAZ 5: TESLİMLER (SUBMISSIONS), İNCELEMELER (REVIEWS) VE TOPLANTILAR (MEETINGS)
# ============================================================================

def build_submission_response(submission: models.Submission) -> schemas.SubmissionResponse:
	review_list = [
		schemas.ReviewResponse(
			id=rev.id,
			submission_id=rev.submission_id,
			reviewer_id=rev.reviewer_id,
			reviewer_name=rev.reviewer.full_name if rev.reviewer else "Bilinmiyor",
			decision=rev.decision,
			score=rev.score,
			feedback=rev.feedback,
			created_at=rev.created_at,
		)
		for rev in submission.reviews
	]
	return schemas.SubmissionResponse(
		id=submission.id,
		task_id=submission.task_id,
		submitted_by=submission.submitted_by,
		submitter_name=submission.submitter.full_name if submission.submitter else "Bilinmiyor",
		version=submission.version,
		content_url=submission.content_url,
		notes=submission.notes,
		file_name=submission.file_name,
		download_url=f"/api/submissions/{submission.id}/download" if submission.file_path else None,
		status=submission.status,
		created_at=submission.created_at,
		reviews=review_list,
	)


@app.post("/api/tasks/{task_id}/submissions", response_model=schemas.SubmissionResponse, status_code=status.HTTP_201_CREATED)
def create_submission(
	task_id: int,
	payload: schemas.SubmissionCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Göreve yeni sürüm teslimi ekler ve görevi otomatik 'in_review' durumuna geçirir."""
	task, membership = get_task_and_verify_member(task_id, current_user.id, db)
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici rolündeki üyeler teslim gönderemez.")

	if not payload.content_url and not payload.notes:
		raise HTTPException(status_code=400, detail="Teslim için bağlantı (content_url) veya açıklama (notes) girilmelidir.")

	if task.assignee_id is not None and task.assignee_id != current_user.id:
		raise HTTPException(status_code=403, detail="Bu goreve yalnizca atanan arastirmaci teslim yapabilir.")
	if task.status not in {"in_progress", "revision_requested"}:
		raise HTTPException(status_code=400, detail=f"'{task.status}' durumundaki goreve yeni teslim yapilamaz.")
	inc_deps = db.query(models.TaskDependency).join(models.Task, models.TaskDependency.depends_on_task_id == models.Task.id).filter(models.TaskDependency.task_id == task.id, models.Task.status != "approved").all()
	if inc_deps:
		raise HTTPException(status_code=400, detail="Onkosul gorevler onaylanmadan teslim yapilamaz.")
	latest_sub = db.query(models.Submission).filter(models.Submission.task_id == task.id).order_by(models.Submission.version.desc()).first()
	last_version = latest_sub.version if latest_sub else 0

	submission = models.Submission(
		task_id=task.id,
		submitted_by=current_user.id,
		version=last_version + 1,
		content_url=payload.content_url.strip() if payload.content_url else None,
		notes=payload.notes.strip() if payload.notes else None,
		status="submitted",
	)
	try:
		db.add(submission)
		task.status = "in_review"
		db.commit()
		db.refresh(submission)
	except IntegrityError:
		db.rollback()
		raise HTTPException(status_code=409, detail="Ayni anda baska bir teslim yapildi, tekrar deneyin.")
	return build_submission_response(submission)



ALLOWED_EXTENSIONS = {".pdf", ".doc", ".docx"}
UPLOAD_DIR = os.path.join("backend", "uploads")


@app.post("/api/tasks/{task_id}/submissions/upload", response_model=schemas.SubmissionResponse, status_code=status.HTTP_201_CREATED)
def upload_submission_file(
	task_id: int,
	file: UploadFile = File(...),
	notes: str | None = Form(None),
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Goreve PDF veya Word (.pdf, .doc, .docx) dosyasi yukleyerek yeni surum teslimi olusturur."""
	task, membership = get_task_and_verify_member(task_id, current_user.id, db)
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="Izleyici rolundeki uyeler teslim gonderemez.")
	if task.assignee_id is not None and task.assignee_id != current_user.id:
		raise HTTPException(status_code=403, detail="Bu goreve yalnizca atanan arastirmaci teslim yapabilir.")
	if task.status not in {"in_progress", "revision_requested"}:
		raise HTTPException(status_code=400, detail=f"'{task.status}' durumundaki goreve yeni teslim yapilamaz.")

	inc_deps = db.query(models.TaskDependency).join(models.Task, models.TaskDependency.depends_on_task_id == models.Task.id).filter(models.TaskDependency.task_id == task.id, models.Task.status != "approved").all()
	if inc_deps:
		raise HTTPException(status_code=400, detail="Onkosul gorevler onaylanmadan teslim yapilamaz.")

	ext = os.path.splitext(file.filename or "")[1].lower()
	if ext not in ALLOWED_EXTENSIONS:
		raise HTTPException(status_code=400, detail="Yalnizca PDF veya Word (.pdf, .doc, .docx) dosyalari yuklenebilir.")

	os.makedirs(UPLOAD_DIR, exist_ok=True)
	safe_name = f"task_{task.id}_{uuid.uuid4().hex}{ext}"
	saved_path = os.path.join(UPLOAD_DIR, safe_name)

	with open(saved_path, "wb") as out_file:
		out_file.write(file.file.read())

	latest_sub = db.query(models.Submission).filter(models.Submission.task_id == task.id).order_by(models.Submission.version.desc()).first()
	next_version = (latest_sub.version + 1) if latest_sub else 1

	submission = models.Submission(
		task_id=task.id,
		submitted_by=current_user.id,
		version=next_version,
		notes=notes.strip() if notes else None,
		file_name=file.filename,
		file_path=saved_path,
		status="submitted",
	)

	try:
		db.add(submission)
		task.status = "in_review"
		db.commit()
		db.refresh(submission)
	except IntegrityError:
		db.rollback()
		if os.path.exists(saved_path):
			os.remove(saved_path)
		raise HTTPException(status_code=409, detail="Ayni anda baska bir teslim yapildi, tekrar deneyin.")

	return build_submission_response(submission)


@app.get("/api/submissions/{submission_id}/download")
def download_submission_file(
	submission_id: int,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Teslime yuklenmis PDF veya Word dosyasini indirir."""
	submission = db.query(models.Submission).filter(models.Submission.id == submission_id).first()
	if not submission:
		raise HTTPException(status_code=404, detail="Teslim kaydi bulunamadi.")

	get_task_and_verify_member(submission.task_id, current_user.id, db)

	if not submission.file_path or not os.path.exists(submission.file_path):
		raise HTTPException(status_code=404, detail="Bu teslime ait indirilebilir bir dosya bulunamadi.")

	return FileResponse(
		path=submission.file_path,
		filename=submission.file_name or os.path.basename(submission.file_path),
		media_type="application/octet-stream",
	)


@app.get("/api/tasks/{task_id}/submissions", response_model=list[schemas.SubmissionResponse])
def list_task_submissions(
	task_id: int,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Bir göreve yapılmış tüm teslim sürümlerini ve incelemelerini listeler."""
	task, _ = get_task_and_verify_member(task_id, current_user.id, db)
	submissions = (
		db.query(models.Submission)
		.filter(models.Submission.task_id == task.id)
		.order_by(models.Submission.version.desc())
		.all()
	)
	return [build_submission_response(s) for s in submissions]


@app.post("/api/submissions/{submission_id}/reviews", response_model=schemas.ReviewResponse, status_code=status.HTTP_201_CREATED)
def create_review(
	submission_id: int,
	payload: schemas.ReviewCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Yalnızca proje sahibi (owner) teslimi onaylayabilir veya revizyon isteyebilir."""
	submission = db.query(models.Submission).filter(models.Submission.id == submission_id).first()
	if not submission:
		raise HTTPException(status_code=404, detail="Teslim kaydı bulunamadı.")

	task, membership = get_task_and_verify_member(submission.task_id, current_user.id, db)
	if membership.role != "owner":
		raise HTTPException(status_code=403, detail="Yalnızca proje sahibi (owner) teslim incelemesi yapabilir.")

	latest_sub = db.query(models.Submission).filter(models.Submission.task_id == submission.task_id).order_by(models.Submission.version.desc()).first()
	if not latest_sub or submission.id != latest_sub.id:
		raise HTTPException(status_code=400, detail="Eski surume karar verilemez, yalnizca en guncel surum incelenebilir.")
	if task.status != "in_review":
		raise HTTPException(status_code=400, detail="Gorev su anda inceleme (in_review) durumunda degil.")
	review = models.Review(
		submission_id=submission.id,
		reviewer_id=current_user.id,
		decision=payload.decision,
		score=payload.score,
		feedback=payload.feedback.strip() if payload.feedback else None,
	)
	db.add(review)

	submission.status = payload.decision
	task.status = payload.decision

	db.commit()
	db.refresh(review)

	return schemas.ReviewResponse(
		id=review.id,
		submission_id=review.submission_id,
		reviewer_id=review.reviewer_id,
		reviewer_name=current_user.full_name,
		decision=review.decision,
		score=review.score,
		feedback=review.feedback,
		created_at=review.created_at,
	)


@app.post("/api/projects/{project_id}/meetings", response_model=schemas.MeetingResponse, status_code=status.HTTP_201_CREATED)
def create_meeting(
	project_id: int,
	payload: schemas.MeetingCreate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Proje için yeni toplantı kaydı oluşturur."""
	membership = get_membership(project_id, current_user.id, db)
	if not membership:
		raise HTTPException(status_code=403, detail="Bu projeye erişim yetkiniz yok.")
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici rolündeki üyeler toplantı oluşturamaz.")

	scheduled_naive = (
		payload.scheduled_at.astimezone(timezone.utc).replace(tzinfo=None)
		if payload.scheduled_at.tzinfo
		else payload.scheduled_at
	)

	meeting = models.Meeting(
		project_id=project_id,
		created_by=current_user.id,
		title=payload.title.strip(),
		agenda=payload.agenda.strip() if payload.agenda else None,
		scheduled_at=scheduled_naive,
		location_or_link=payload.location_or_link.strip() if payload.location_or_link else None,
		notes=payload.notes.strip() if payload.notes else None,
	)
	db.add(meeting)
	db.commit()
	db.refresh(meeting)

	return schemas.MeetingResponse(
		id=meeting.id,
		project_id=meeting.project_id,
		created_by=meeting.created_by,
		creator_name=current_user.full_name,
		title=meeting.title,
		agenda=meeting.agenda,
		scheduled_at=meeting.scheduled_at,
		location_or_link=meeting.location_or_link,
		notes=meeting.notes,
		created_at=meeting.created_at,
	)


@app.get("/api/projects/{project_id}/meetings", response_model=list[schemas.MeetingResponse])
def list_project_meetings(
	project_id: int,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Projenin tüm toplantılarını kronolojik sırada listeler."""
	membership = get_membership(project_id, current_user.id, db)
	if not membership:
		raise HTTPException(status_code=403, detail="Bu projeye erişim yetkiniz yok.")

	meetings = (
		db.query(models.Meeting)
		.filter(models.Meeting.project_id == project_id)
		.order_by(models.Meeting.scheduled_at.asc())
		.all()
	)
	return [
		schemas.MeetingResponse(
			id=m.id,
			project_id=m.project_id,
			created_by=m.created_by,
			creator_name=m.creator.full_name if m.creator else "Bilinmiyor",
			title=m.title,
			agenda=m.agenda,
			scheduled_at=m.scheduled_at,
			location_or_link=m.location_or_link,
			notes=m.notes,
			created_at=m.created_at,
		)
		for m in meetings
	]


@app.patch("/api/meetings/{meeting_id}", response_model=schemas.MeetingResponse)
def update_meeting(
	meeting_id: int,
	payload: schemas.MeetingUpdate,
	current_user: models.User = Depends(get_current_user),
	db: Session = Depends(get_db),
):
	"""Toplantı bilgilerini veya toplantı sonrası alınan tutanak notlarını günceller."""
	meeting = db.query(models.Meeting).filter(models.Meeting.id == meeting_id).first()
	if not meeting:
		raise HTTPException(status_code=404, detail="Toplantı bulunamadı.")

	membership = get_membership(meeting.project_id, current_user.id, db)
	if not membership:
		raise HTTPException(status_code=403, detail="Bu projeye erişim yetkiniz yok.")
	if membership.role == "viewer":
		raise HTTPException(status_code=403, detail="İzleyici rolündeki üyeler toplantıyı düzenleyemez.")

	update_data = payload.model_dump(exclude_unset=True)
	if "scheduled_at" in update_data and update_data["scheduled_at"] is not None:
		dt = update_data["scheduled_at"]
		update_data["scheduled_at"] = (
			dt.astimezone(timezone.utc).replace(tzinfo=None) if dt.tzinfo else dt
		)

	for field, value in update_data.items():
		setattr(meeting, field, value.strip() if isinstance(value, str) else value)

	db.commit()
	db.refresh(meeting)

	return schemas.MeetingResponse(
		id=meeting.id,
		project_id=meeting.project_id,
		created_by=meeting.created_by,
		creator_name=meeting.creator.full_name if meeting.creator else "Bilinmiyor",
		title=meeting.title,
		agenda=meeting.agenda,
		scheduled_at=meeting.scheduled_at,
		location_or_link=meeting.location_or_link,
		notes=meeting.notes,
		created_at=meeting.created_at,
	)

# Faz 6: toplantı katılımcıları ve karara bağlı görevler.
from meeting_phase6 import register_meeting_routes
register_meeting_routes(app, get_current_user, get_db)

# Faz 8: üyeliğe göre kapsamlanan, salt okunur panel ve raporlar.
from reports_phase8 import register_report_routes
register_report_routes(app, get_current_user, get_db)
