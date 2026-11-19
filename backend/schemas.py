from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr


# Yeni kullanıcı kaydı (Register) için gelen veri
class UserCreate(BaseModel):
	full_name: str
	email: EmailStr
	password: str
	role: Optional[str] = "researcher"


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
