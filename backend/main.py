from datetime import datetime, timedelta, timezone
import hashlib
import secrets

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from database import engine, get_db
from email_service import send_reset_code_email
import models
import schemas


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


# Şifre ve sıfırlama kodlarını SHA-256 ile güvenli hash'lemek için yardımcı fonksiyon
def hash_value(value: str) -> str:
	return hashlib.sha256(value.encode()).hexdigest()


@app.get("/health")
def health_check():
	return {"status": "ok", "database": "connected"}


# 1. Yeni Hesap Oluşturma (Account Register)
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


# 2. Giriş Yapma (Account Login)
@app.post("/api/accounts/login", response_model=schemas.UserResponse)
def login_user(credentials: schemas.UserLogin, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.email == credentials.email).first()
	if not user or user.hashed_password != hash_value(credentials.password):
		raise HTTPException(status_code=401, detail="E-posta veya parola hatalı.")
	if not user.is_active:
		raise HTTPException(status_code=403, detail="Hesap pasif durumda.")
	return user


# 3. Kullanıcı Bilgilerini Getirme (Account Detail)
@app.get("/api/accounts/{user_id}", response_model=schemas.UserResponse)
def get_user(user_id: int, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.id == user_id).first()
	if not user:
		raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")
	return user


# 4. Profil İsmi Güncelleme (Update Full Name)
@app.put("/api/accounts/{user_id}", response_model=schemas.UserResponse)
def update_user_profile(user_id: int, payload: schemas.UserUpdate, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.id == user_id).first()
	if not user:
		raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")

	user.full_name = payload.full_name.strip()
	db.commit()
	db.refresh(user)
	return user


# 5. Şifremi Unuttum (E-posta Gönderimi + Veritabanında SHA-256 Hashli Saklama)
@app.post("/api/accounts/forgot-password")
def forgot_password(request: schemas.ForgotPasswordRequest, db: Session = Depends(get_db)):
	user = db.query(models.User).filter(models.User.email == request.email).first()
	if not user:
		raise HTTPException(status_code=404, detail="Bu e-posta adresine ait hesap bulunamadı.")

	# Önceki kullanılmamış kodları geçersiz kıl
	db.query(models.PasswordResetCode).filter(
		models.PasswordResetCode.user_id == user.id,
		models.PasswordResetCode.used == False,
	).update({"used": True})

	# 6 haneli tek kullanımlık sıfırlama kodu üret ve SHA-256 ile hashleyerek DB'ye kaydet
	raw_code = str(secrets.randbelow(900000) + 100000)
	reset_entry = models.PasswordResetCode(
		user_id=user.id,
		code_hash=hash_value(raw_code),
		expires_at=utc_now() + timedelta(minutes=15),
		used=False,
	)
	db.add(reset_entry)
	db.commit()

	# E-posta servisi ile kullanıcının kayıtlı e-posta adresine gönder
	delivery_info = send_reset_code_email(to_email=user.email, reset_code=raw_code)

	response = {
		"message": "Şifre sıfırlama doğrulama kodu kayıtlı e-posta adresinize gönderildi.",
		"email": user.email,
		"delivery": delivery_info["delivery"],
	}
	# SMTP henüz yapılandırılmadıysa geliştirme/test sürecinde frontend'in görebilmesi için kodu döner
	if delivery_info["delivery"] == "console_dev":
		response["reset_code"] = raw_code

	return response


# 6. Şifre Sıfırlama (Yeni Şifreyi Kaydetme)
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


# --- FON VE HARCAMA ENDPOINT'LERİ ---

@app.post("/api/funds", response_model=schemas.FundResponse, status_code=201)
def create_fund(fund: schemas.FundCreate, db: Session = Depends(get_db)):
	owner = db.query(models.User).filter(models.User.id == fund.owner_id).first()
	if not owner:
		raise HTTPException(status_code=404, detail="Fon sahibi kullanıcı bulunamadı.")
	existing = db.query(models.Fund).filter(models.Fund.grant_code == fund.grant_code).first()
	if existing:
		raise HTTPException(status_code=400, detail="Bu hibe kodu (grant_code) zaten mevcut.")
	new_fund = models.Fund(**fund.model_dump())
	db.add(new_fund)
	db.commit()
	db.refresh(new_fund)
	return new_fund


@app.get("/api/funds", response_model=list[schemas.FundResponse])
def list_funds(db: Session = Depends(get_db)):
	return db.query(models.Fund).all()


@app.post("/api/expenses", response_model=schemas.ExpenseResponse, status_code=201)
def create_expense(expense: schemas.ExpenseCreate, db: Session = Depends(get_db)):
	fund = db.query(models.Fund).filter(models.Fund.id == expense.fund_id).first()
	if not fund:
		raise HTTPException(status_code=404, detail="İlgili fon bulunamadı.")
	new_expense = models.Expense(**expense.model_dump())
	db.add(new_expense)
	db.commit()
	db.refresh(new_expense)
	return new_expense


@app.get("/api/metrics/dashboard", response_model=schemas.DashboardMetrics)
def get_dashboard_metrics(db: Session = Depends(get_db)):
	funds = db.query(models.Fund).all()
	expenses = db.query(models.Expense).filter(models.Expense.approved == True).all()

	total_budget = sum(f.total_budget for f in funds)
	total_spent = sum(e.amount for e in expenses)
	remaining = total_budget - total_spent
	rate = round((total_spent / total_budget) * 100, 2) if total_budget > 0 else 0.0

	return {
		"total_funds_count": len(funds),
		"total_allocated_budget": total_budget,
		"total_spent": total_spent,
		"remaining_budget": remaining,
		"utilization_rate_percent": rate,
	}
