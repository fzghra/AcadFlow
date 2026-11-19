import hashlib
import secrets
from fastapi import FastAPI, Depends, HTTPException, status
from sqlalchemy.orm import Session
from database import engine, get_db
import models, schemas

# Tabloları oluştur
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="AcadFlow API")

# Şifreleri güvenli hash'lemek için yardımcı fonksiyon
def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

# Geçici şifre sıfırlama kodlarını hafızada tutacak sözlük (email -> reset_code)
reset_codes_store = {}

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
        hashed_password=hash_password(user.password),
        role=user.role
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

# 2. Kullanıcı Bilgilerini Getirme (Account Detail)
@app.get("/api/accounts/{user_id}", response_model=schemas.UserResponse)
def get_user(user_id: int, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")
    return user

# 3. Şifremi Unuttum (Doğrulama Kodu Üretme)
@app.post("/api/accounts/forgot-password")
def forgot_password(request: schemas.ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == request.email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Bu e-posta adresine ait hesap bulunamadı.")
    
    # 6 haneli tek kullanımlık sıfırlama kodu üret
    code = str(secrets.randbelow(900000) + 100000)
    reset_codes_store[request.email] = code
    
    # Geliştirme aşamasında test edebilmeniz için kodu yanıtta da dönüyoruz
    return {
        "message": "Şifre sıfırlama kodu oluşturuldu.",
        "email": request.email,
        "reset_code": code
    }

# 4. Şifre Sıfırlama (Yeni Şifreyi Kaydetme)
@app.post("/api/accounts/reset-password")
def reset_password(request: schemas.ResetPasswordRequest, db: Session = Depends(get_db)):
    saved_code = reset_codes_store.get(request.email)
    if not saved_code or saved_code != request.reset_code:
        raise HTTPException(status_code=400, detail="Geçersiz veya süresi dolmuş sıfırlama kodu.")
    
    user = db.query(models.User).filter(models.User.email == request.email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")
    
    user.hashed_password = hash_password(request.new_password)
    db.commit()
    
    # Kullanılan kodu sil
    del reset_codes_store[request.email]
    return {"message": "Şifreniz başarıyla güncellendi."}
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
        "utilization_rate_percent": rate
    }
