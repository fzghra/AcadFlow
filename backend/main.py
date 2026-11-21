from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from fastapi import FastAPI, Depends, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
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
