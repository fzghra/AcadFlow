from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship

from database import Base


def utc_now():
    """Veritabani kayitlari icin zaman diliminden bagimsiz (naive) UTC zaman damgasi uretir."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


# ============================================================================
# FAZ 2: KULLANICI VE HESAP YONETIMI MODELLERI
# ============================================================================

class User(Base):
    """Sistemdeki akademisyen ve arastirmaci kullanicilari temsil eden ana tablo."""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="researcher")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utc_now)

    reset_codes = relationship(
        "PasswordResetCode", back_populates="user", cascade="all, delete-orphan"
    )
    owned_projects = relationship(
        "Project", back_populates="owner", cascade="all, delete-orphan"
    )
    memberships = relationship(
        "ProjectMember", back_populates="user", cascade="all, delete-orphan"
    )
    created_tasks = relationship(
        "Task", foreign_keys="Task.created_by", back_populates="creator"
    )
    assigned_tasks = relationship(
        "Task", foreign_keys="Task.assignee_id", back_populates="assignee"
    )
    task_comments = relationship(
        "TaskComment", back_populates="author", cascade="all, delete-orphan"
    )


class PasswordResetCode(Base):
    """Parola sifirlama islemlerinde tek kullanimlik ve sureli dogrulama kodlarini tutar."""
    __tablename__ = "password_reset_codes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    code_hash = Column(String, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utc_now)

    user = relationship("User", back_populates="reset_codes")


# ============================================================================
# FAZ 3: PROJE, UYELIK VE DAVET YONETIMI MODELLERI
# ============================================================================

class Project(Base):
    """Akademik arastirma projelerini ve temel meta verilerini saklayan tablo."""
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    project_type = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    objectives = Column(Text, nullable=True)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=utc_now)

    owner = relationship("User", back_populates="owned_projects")
    members = relationship(
        "ProjectMember", back_populates="project", cascade="all, delete-orphan"
    )
    invitations = relationship(
        "ProjectInvitation", back_populates="project", cascade="all, delete-orphan"
    )
    tasks = relationship(
        "Task", back_populates="project", cascade="all, delete-orphan"
    )


class ProjectMember(Base):
    """Projeler ve kullanicilar arasindaki coka-cok (N:M) uyelik ve rol iliskisini tutar."""
    __tablename__ = "project_members"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    role = Column(String, default="researcher", nullable=False)
    joined_at = Column(DateTime, default=utc_now)

    project = relationship("Project", back_populates="members")
    user = relationship("User", back_populates="memberships")


class ProjectInvitation(Base):
    """Proje sahibinin arastirmacilari projeye davet etme sureclerini ve durumunu yonetir."""
    __tablename__ = "project_invitations"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    inviter_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    invitee_email = Column(String, index=True, nullable=False)
    role = Column(String, default="researcher", nullable=False)
    status = Column(String, default="pending", nullable=False)
    created_at = Column(DateTime, default=utc_now)

    project = relationship("Project", back_populates="invitations")
    inviter = relationship("User")


# ============================================================================
# FAZ 4: GOREV, ALT GOREV, KONTROL LISTESI, BAGIMLILIK VE YORUM MODELLERI
# ============================================================================

class Task(Base):
    """
    Projeler altindaki is paketlerini ve gorevleri tutan ana tablo.
    Self-referential parent_task_id alani sayesinde alt gorev yapisini destekler.
    """
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False, index=True)
    parent_task_id = Column(Integer, ForeignKey("tasks.id"), nullable=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    expected_output = Column(Text, nullable=True)
    status = Column(String, default="todo", nullable=False, index=True)
    priority = Column(String, default="medium", nullable=False)
    due_date = Column(Date, nullable=True)
    assignee_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

    project = relationship("Project", back_populates="tasks")
    creator = relationship("User", foreign_keys=[created_by], back_populates="created_tasks")
    assignee = relationship("User", foreign_keys=[assignee_id], back_populates="assigned_tasks")

    parent_task = relationship("Task", remote_side=[id], back_populates="subtasks")
    subtasks = relationship("Task", back_populates="parent_task", cascade="all, delete-orphan")

    checklist_items = relationship(
        "TaskChecklistItem", back_populates="task", cascade="all, delete-orphan"
    )
    comments = relationship(
        "TaskComment", back_populates="task", cascade="all, delete-orphan"
    )


class TaskChecklistItem(Base):
    """Bir gorevin tamamlanmasi icin gereken alt kontrol adimlarini tutar."""
    __tablename__ = "task_checklist_items"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, ForeignKey("tasks.id"), nullable=False, index=True)
    content = Column(String, nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utc_now)

    task = relationship("Task", back_populates="checklist_items")


class TaskDependency(Base):
    """Gorevler arasi onkosul (bagimlilik) iliskilerini saklar."""
    __tablename__ = "task_dependencies"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, ForeignKey("tasks.id"), nullable=False, index=True)
    depends_on_task_id = Column(Integer, ForeignKey("tasks.id"), nullable=False, index=True)
    created_at = Column(DateTime, default=utc_now)

    task = relationship("Task", foreign_keys=[task_id])
    depends_on_task = relationship("Task", foreign_keys=[depends_on_task_id])


class TaskComment(Base):
    """Proje uyelerinin gorev bazli iletisim ve ilerleme notlarini tutar."""
    __tablename__ = "task_comments"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, ForeignKey("tasks.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=utc_now)

    task = relationship("Task", back_populates="comments")
    author = relationship("User", back_populates="task_comments")


# ============================================================================
# FAZ 5: TESLIMLER (SUBMISSIONS), INCELEMELER (REVIEWS) VE TOPLANTILAR (MEETINGS)
# ============================================================================

class Submission(Base):
<<<<<<< HEAD
	"""Bir göreve ait akademik çıktı, dosya bağlantısı ve sürüm teslimlerini tutar."""
	__tablename__ = "submissions"

	id = Column(Integer, primary_key=True, index=True)
	task_id = Column(Integer, ForeignKey("tasks.id"), nullable=False, index=True)
	submitted_by = Column(Integer, ForeignKey("users.id"), nullable=False)
	file_name = Column(String, nullable=True)
	file_path = Column(String, nullable=True)
	version = Column(Integer, default=1, nullable=False)
	content_url = Column(String, nullable=True)
	notes = Column(Text, nullable=True)
	status = Column(String, default="submitted", nullable=False)
	created_at = Column(DateTime, default=utc_now)

	task = relationship("Task")
	submitter = relationship("User")
	reviews = relationship("Review", back_populates="submission", cascade="all, delete-orphan")
	__table_args__ = (
		UniqueConstraint("task_id", "version", name="uq_submission_task_version"),
	)
=======
    """Bir goreve ait akademik cikti, dosya baglantisi ve surum teslimlerini tutar."""
    __tablename__ = "submissions"
    __table_args__ = (
        UniqueConstraint("task_id", "version", name="uq_submission_task_version"),
    )
>>>>>>> 530233d (fix(models): add UniqueConstraint on submission task_id and version)

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, ForeignKey("tasks.id"), nullable=False, index=True)
    submitted_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    file_name = Column(String, nullable=True)
    file_path = Column(String, nullable=True)
    version = Column(Integer, default=1, nullable=False)
    content_url = Column(String, nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String, default="submitted", nullable=False)
    created_at = Column(DateTime, default=utc_now)

    task = relationship("Task")
    submitter = relationship("User")
    reviews = relationship("Review", back_populates="submission", cascade="all, delete-orphan")


class Review(Base):
    """Proje yurutucusunun teslim edilen ciktilara yaptigi degerlendirme ve kararlari tutar."""
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(Integer, ForeignKey("submissions.id"), nullable=False, index=True)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    decision = Column(String, nullable=False)
    score = Column(Integer, nullable=True)
    feedback = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now)

    submission = relationship("Submission", back_populates="reviews")
    reviewer = relationship("User")


class Meeting(Base):
    """Proje ekibinin toplanti planlarini, gundemini ve toplanti tutanaklarini saklar."""
    __tablename__ = "meetings"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False, index=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String, nullable=False)
    agenda = Column(Text, nullable=True)
    scheduled_at = Column(DateTime, nullable=False)
    location_or_link = Column(String, nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now)

	project = relationship("Project")
	creator = relationship("User")

# Faz 6: toplantı katılımcıları ve karara bağlı görevler.
from meeting_phase6_models import MeetingParticipant, MeetingDecision
