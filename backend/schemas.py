from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr


# --- KULLANICI ŞEMALARI ---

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


# --- PROJE, ÜYELİK VE DAVET ŞEMALARI ---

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