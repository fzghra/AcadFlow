from datetime import datetime
from sqlalchemy import Boolean, Column, DateTime, Integer, String, Float, ForeignKey
from sqlalchemy.orm import relationship
from database import Base


class User(Base):
	__tablename__ = "users"

	id = Column(Integer, primary_key=True, index=True)
	full_name = Column(String, nullable=False)
	email = Column(String, unique=True, index=True, nullable=False)
	hashed_password = Column(String, nullable=False)
	role = Column(String, default="researcher")
	is_active = Column(Boolean, default=True)
	created_at = Column(DateTime, default=datetime.utcnow)


class Fund(Base):
	__tablename__ = "funds"

	id = Column(Integer, primary_key=True, index=True)
	title = Column(String, nullable=False)
	grant_code = Column(String, unique=True, index=True, nullable=False)
	total_budget = Column(Float, nullable=False)
	currency = Column(String, default="TRY")
	owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
	created_at = Column(DateTime, default=datetime.utcnow)

	owner = relationship("User", backref="funds")


class Expense(Base):
	__tablename__ = "expenses"

	id = Column(Integer, primary_key=True, index=True)
	fund_id = Column(Integer, ForeignKey("funds.id"), nullable=False)
	title = Column(String, nullable=False)
	category = Column(String, default="general")
	amount = Column(Float, nullable=False)
	approved = Column(Boolean, default=True)
	created_at = Column(DateTime, default=datetime.utcnow)

	fund = relationship("Fund", backref="expenses")
