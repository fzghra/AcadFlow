from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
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


class PasswordResetCode(Base):
	__tablename__ = "password_reset_codes"

	id = Column(Integer, primary_key=True, index=True)
	user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
	code_hash = Column(String, nullable=False, index=True)
	expires_at = Column(DateTime, nullable=False)
	used = Column(Boolean, default=False)
	created_at = Column(DateTime, default=utc_now)

	user = relationship("User", back_populates="reset_codes")


class Fund(Base):
	__tablename__ = "funds"

	id = Column(Integer, primary_key=True, index=True)
	title = Column(String, nullable=False)
	grant_code = Column(String, unique=True, index=True, nullable=False)
	total_budget = Column(Float, nullable=False)
	currency = Column(String, default="TRY")
	owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
	created_at = Column(DateTime, default=utc_now)

	owner = relationship("User", backref="funds")


class Expense(Base):
	__tablename__ = "expenses"

	id = Column(Integer, primary_key=True, index=True)
	fund_id = Column(Integer, ForeignKey("funds.id"), nullable=False)
	title = Column(String, nullable=False)
	category = Column(String, default="general")
	amount = Column(Float, nullable=False)
	approved = Column(Boolean, default=True)
	created_at = Column(DateTime, default=utc_now)

	fund = relationship("Fund", backref="expenses")


class Collection(Base):
	__tablename__ = "collections"

	id = Column(Integer, primary_key=True, index=True)
	fund_id = Column(Integer, ForeignKey("funds.id"), nullable=False)
	title = Column(String, nullable=False)
	amount = Column(Float, nullable=False)
	status = Column(String, default="received")  # received (tahsil edildi) | pending (bekleniyor)
	received_date = Column(DateTime, default=utc_now)
	created_at = Column(DateTime, default=utc_now)

	fund = relationship("Fund", backref="collections")
