from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field


# ============================================================================
# FAZ 2: KULLANICI ŞEMALARI
# ============================================================================

class UserCreate(BaseModel):
	full_name: str
	email: EmailStr
	password: str
	role: Optional[str] = "researcher"


class UserLogin(BaseModel):
	email: EmailStr
	password: str


class UserUpdate(BaseModel):
	full_name: str


class UserResponse(BaseModel):
	id: int
	full_name: str
	email: EmailStr
	role: str
	is_active: bool
	created_at: datetime

	class Config:
		from_attributes = True


class ForgotPasswordRequest(BaseModel):
	email: EmailStr


class ResetPasswordRequest(BaseModel):
	email: EmailStr
	reset_code: str
	new_password: str


# ============================================================================
# FAZ 3: PROJE, ÜYELİK VE DAVET ŞEMALARI
# ============================================================================

class ProjectCreate(BaseModel):
	title: str
	project_type: str
	description: Optional[str] = None
	objectives: Optional[str] = None
	start_date: Optional[date] = None
	end_date: Optional[date] = None


class ProjectResponse(ProjectCreate):
	id: int
	owner_id: int
	created_at: datetime

	class Config:
		from_attributes = True


class ProjectMemberResponse(BaseModel):
	user_id: int
	full_name: str
	email: EmailStr
	role: str
	joined_at: datetime


class ProjectDetailResponse(ProjectResponse):
	members: list[ProjectMemberResponse] = []


class InvitationCreate(BaseModel):
	invitee_email: EmailStr
	role: Literal["researcher", "viewer"] = "researcher"


class InvitationRespond(BaseModel):
	action: Literal["accept", "reject"]


class InvitationResponse(BaseModel):
	id: int
	project_id: int
	project_title: str
	inviter_id: int
	invitee_email: EmailStr
	role: str
	status: str
	created_at: datetime


# ============================================================================
# FAZ 4: GÖREV, KONTROL LİSTESİ, BAĞIMLILIK, YORUM VE KANBAN ŞEMALARI
# ============================================================================

# Sistem genelinde geçerli görev durumları ve öncelik seviyeleri
TaskStatus = Literal["todo", "in_progress", "in_review", "revision_requested", "approved"]
TaskPriority = Literal["low", "medium", "high", "critical"]


class TaskCreate(BaseModel):
	"""Yeni görev veya alt görev oluşturma isteği için doğrulama şeması."""
	title: str = Field(..., min_length=1, description="Görev başlığı")
	description: Optional[str] = None
	expected_output: Optional[str] = Field(None, description="Beklenen somut akademik çıktı")
	priority: TaskPriority = "medium"
	due_date: Optional[date] = None
	assignee_id: Optional[int] = Field(None, description="Sorumlu proje üyesinin kullanıcı ID'si")
	parent_task_id: Optional[int] = Field(None, description="Alt görev ise bağlı olduğu üst görev ID'si")


class TaskUpdate(BaseModel):
	"""Mevcut görevin temel bilgilerini ve sorumlusunu güncelleme şeması."""
	title: Optional[str] = Field(None, min_length=1)
	description: Optional[str] = None
	expected_output: Optional[str] = None
	priority: Optional[TaskPriority] = None
	due_date: Optional[date] = None
	assignee_id: Optional[int] = None


class TaskStatusUpdate(BaseModel):
	"""
	Görev durum geçişi (State Transition) isteği.
	Geçiş kuralları sunucu tarafındaki durum geçiş tablosuyla denetlenir.
	"""
	status: TaskStatus


class ChecklistItemCreate(BaseModel):
	"""Göreve yeni kontrol listesi maddesi ekleme şeması."""
	content: str = Field(..., min_length=1)


class ChecklistItemUpdate(BaseModel):
	"""Kontrol listesi maddesinin metnini veya tamamlanma durumunu güncelleme şeması."""
	content: Optional[str] = Field(None, min_length=1)
	is_completed: Optional[bool] = None


class ChecklistItemResponse(BaseModel):
	id: int
	task_id: int
	content: str
	is_completed: bool
	created_at: datetime

	class Config:
		from_attributes = True


class TaskDependencyCreate(BaseModel):
	"""Bir göreve önkoşul görevi bağlama şeması."""
	depends_on_task_id: int = Field(..., description="Önce tamamlanması gereken görevin ID'si")


class TaskDependencyResponse(BaseModel):
	id: int
	task_id: int
	depends_on_task_id: int
	depends_on_task_title: str
	depends_on_task_status: str
	created_at: datetime


class TaskCommentCreate(BaseModel):
	"""Görev altına yorum ekleme şeması."""
	content: str = Field(..., min_length=1)


class TaskCommentResponse(BaseModel):
	id: int
	task_id: int
	user_id: int
	author_name: str
	content: str
	created_at: datetime


class SubtaskSummaryResponse(BaseModel):
	"""Görev detayında alt görevleri özet göstermek için kullanılan hafif şema."""
	id: int
	title: str
	status: str
	priority: str
	assignee_id: Optional[int] = None
	due_date: Optional[date] = None


class TaskResponse(BaseModel):
	"""Liste görünümleri için temel görev yanıt şeması."""
	id: int
	project_id: int
	parent_task_id: Optional[int] = None
	title: str
	description: Optional[str] = None
	expected_output: Optional[str] = None
	status: str
	priority: str
	due_date: Optional[date] = None
	assignee_id: Optional[int] = None
	assignee_name: Optional[str] = None
	created_by: int
	created_at: datetime
	updated_at: datetime
	checklist_progress: str = "0/0"


class TaskDetailResponse(TaskResponse):
	"""Tekil görev ekranı için alt görevler, kontrol listesi, bağımlılıklar ve yorumları içeren tam şema."""
	subtasks: list[SubtaskSummaryResponse] = []
	checklist_items: list[ChecklistItemResponse] = []
	dependencies: list[TaskDependencyResponse] = []
	comments: list[TaskCommentResponse] = []


class KanbanBoardResponse(BaseModel):
	"""Web panelindeki Kanban panosu için görevleri durum sütunlarına göre gruplayan yanıt şeması."""
	project_id: int
	todo: list[TaskResponse] = []
	in_progress: list[TaskResponse] = []
	in_review: list[TaskResponse] = []
	revision_requested: list[TaskResponse] = []
	approved: list[TaskResponse] = []
# ============================================================================
# FAZ 5: TESLİMLER, İNCELEMELER VE TOPLANTILAR ŞEMALARI
# ============================================================================

ReviewDecision = Literal["approved", "revision_requested"]


class SubmissionCreate(BaseModel):
	content_url: Optional[str] = Field(None, description="Dosya veya depo bağlantısı")
	notes: Optional[str] = Field(None, description="Teslim açıklaması")


class ReviewCreate(BaseModel):
	decision: ReviewDecision
	score: Optional[int] = Field(None, ge=0, le=100)
	feedback: Optional[str] = None


class ReviewResponse(BaseModel):
	id: int
	submission_id: int
	reviewer_id: int
	reviewer_name: str
	decision: str
	score: Optional[int] = None
	feedback: Optional[str] = None
	created_at: datetime


class SubmissionResponse(BaseModel):
	id: int
	task_id: int
	submitted_by: int
	submitter_name: str
	version: int
	content_url: Optional[str] = None
	notes: Optional[str] = None
	file_name: Optional[str] = None
	download_url: Optional[str] = None
	status: str
	created_at: datetime
	reviews: list[ReviewResponse] = []


class MeetingCreate(BaseModel):
	title: str = Field(..., min_length=1)
	agenda: Optional[str] = None
	scheduled_at: datetime
	location_or_link: Optional[str] = None
	notes: Optional[str] = None


class MeetingUpdate(BaseModel):
	title: Optional[str] = Field(None, min_length=1)
	agenda: Optional[str] = None
	scheduled_at: Optional[datetime] = None
	location_or_link: Optional[str] = None
	notes: Optional[str] = None


class MeetingResponse(BaseModel):
	id: int
	project_id: int
	created_by: int
	creator_name: str
	title: str
	agenda: Optional[str] = None
	scheduled_at: datetime
	location_or_link: Optional[str] = None
	notes: Optional[str] = None
	created_at: datetime