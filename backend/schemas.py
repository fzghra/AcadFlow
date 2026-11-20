from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr


# Yeni kullanıcı kaydı (Register)
class UserCreate(BaseModel):
	full_name: str
	email: EmailStr
	password: str
	role: Optional[str] = "researcher"


# Kullanıcı girişi (Login)
class UserLogin(BaseModel):
	email: EmailStr
	password: str


# Profil ismi güncelleme (Update)
class UserUpdate(BaseModel):
	full_name: str


# Dışarıya döndürülecek kullanıcı bilgisi (şifre hariç)
class UserResponse(BaseModel):
	id: int
	full_name: str
	email: EmailStr
	role: str
	is_active: bool
	created_at: datetime

	class Config:
		from_attributes = True


# Şifremi Unuttum (Forgot Password) isteği
class ForgotPasswordRequest(BaseModel):
	email: EmailStr


# Şifre Sıfırlama (Reset Password) isteği
class ResetPasswordRequest(BaseModel):
	email: EmailStr
	reset_code: str
	new_password: str


class FundCreate(BaseModel):
	title: str
	grant_code: str
	total_budget: float
	currency: str = "TRY"
	owner_id: int


class FundResponse(BaseModel):
	id: int
	title: str
	grant_code: str
	total_budget: float
	currency: str
	owner_id: int
	created_at: datetime

	class Config:
		from_attributes = True


class ExpenseCreate(BaseModel):
	fund_id: int
	title: str
	category: str = "general"
	amount: float
	approved: bool = True


class ExpenseResponse(BaseModel):
	id: int
	fund_id: int
	title: str
	category: str
	amount: float
	approved: bool
	created_at: datetime

	class Config:
		from_attributes = True


class CollectionCreate(BaseModel):
	fund_id: int
	title: str
	amount: float
	status: str = "received"


class CollectionResponse(BaseModel):
	id: int
	fund_id: int
	title: str
	amount: float
	status: str
	received_date: datetime
	created_at: datetime

	class Config:
		from_attributes = True


class DashboardMetrics(BaseModel):
	total_funds_count: int
	total_allocated_budget: float
	total_collected_cash: float
	total_spent: float
	remaining_budget: float
	net_cash_balance: float
	utilization_rate_percent: float
class FundMetricsResponse(BaseModel):
    fund_id: int
    title: str
    grant_code: str
    currency: str
    total_budget: float
    total_collected_cash: float
    total_spent: float
    remaining_budget: float
    net_cash_balance: float
    utilization_rate_percent: float


class CategoryBreakdownItem(BaseModel):
    category: str
    total_amount: float
    expense_count: int
    percentage_of_spent: float
	