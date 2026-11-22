from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base


def utc_now():
	return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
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


class PasswordResetCode(Base):
	__tablename__ = "password_reset_codes"

	id = Column(Integer, primary_key=True, index=True)
	user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
	code_hash = Column(String, nullable=False, index=True)
	expires_at = Column(DateTime, nullable=False)
	used = Column(Boolean, default=False)
	created_at = Column(DateTime, default=utc_now)

	user = relationship("User", back_populates="reset_codes")


class Project(Base):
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


class ProjectMember(Base):
	__tablename__ = "project_members"

	id = Column(Integer, primary_key=True, index=True)
	project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
	user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
	role = Column(String, default="researcher", nullable=False)
	joined_at = Column(DateTime, default=utc_now)

	project = relationship("Project", back_populates="members")
	user = relationship("User", back_populates="memberships")


class ProjectInvitation(Base):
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
