import hashlib
from datetime import date, datetime, timedelta

from database import Base, SessionLocal, engine
import models


def hash_pw(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def run_seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # 1. Kullanicilar (Danisman + 2 Arastirmaci)
        supervisor = db.query(models.User).filter_by(email="danisman@acadflow.edu.tr").first()
        if not supervisor:
            supervisor = models.User(
                full_name="Prof. Dr. Ahmet Yilmaz",
                email="danisman@acadflow.edu.tr",
                hashed_password=hash_pw("AcadFlow2026!"),
                role="supervisor",
                is_active=True,
            )
            db.add(supervisor)

        researcher1 = db.query(models.User).filter_by(email="zehra@acadflow.edu.tr").first()
        if not researcher1:
            researcher1 = models.User(
                full_name="Fatma Zehra Bilgin",
                email="zehra@acadflow.edu.tr",
                hashed_password=hash_pw("AcadFlow2026!"),
                role="researcher",
                is_active=True,
            )
            db.add(researcher1)

        researcher2 = db.query(models.User).filter_by(email="arastirmaci2@acadflow.edu.tr").first()
        if not researcher2:
            researcher2 = models.User(
                full_name="Elif Kaya",
                email="arastirmaci2@acadflow.edu.tr",
                hashed_password=hash_pw("AcadFlow2026!"),
                role="researcher",
                is_active=True,
            )
            db.add(researcher2)

        db.commit()
        db.refresh(supervisor)
        db.refresh(researcher1)
        db.refresh(researcher2)

        # 2. Ornek Akademik Proje ve Uyelikler
        project = db.query(models.Project).filter_by(
            title="LLM Tabanli Text-to-SQL Performans Analizi"
        ).first()
        if not project:
            project = models.Project(
                title="LLM Tabanli Text-to-SQL Performans Analizi",
                project_type="TUBITAK 2209-A",
                description="Farkli veritabani sema karmasikliklarinda buyuk dil modellerinin SQL uretim basarisinin olculmesi.",
                objectives="Spider ve BIRD kistaslari uzerinde sorgu dogrulugu ve sema budama etkisinin analizi.",
                start_date=date(2026, 10, 1),
                end_date=date(2027, 6, 1),
                owner_id=supervisor.id,
            )
            db.add(project)
            db.commit()
            db.refresh(project)

            db.add_all([
                models.ProjectMember(project_id=project.id, user_id=supervisor.id, role="owner"),
                models.ProjectMember(project_id=project.id, user_id=researcher1.id, role="researcher"),
                models.ProjectMember(project_id=project.id, user_id=researcher2.id, role="researcher"),
            ])
            db.commit()

        # 3. Gorevler, Alt Gorev, Kontrol Listesi ve Bagimlilik
        t1 = db.query(models.Task).filter_by(project_id=project.id, title="Literatur Taramasi ve Veri Seti Secimi").first()
        if not t1:
            t1 = models.Task(
                project_id=project.id,
                title="Literatur Taramasi ve Veri Seti Secimi",
                description="Spider ve BIRD veri setlerindeki tablo sayisi ve JOIN derinligi dagilimlarinin cikarilmasi.",
                expected_output="Karsilastirmali literatür ozet raporu (PDF)",
                status="done",
                priority="high",
                due_date=date(2026, 11, 15),
                assignee_id=researcher1.id,
                created_by=supervisor.id,
            )
            db.add(t1)
            db.commit()
            db.refresh(t1)

            db.add_all([
                models.TaskChecklistItem(task_id=t1.id, content="Spider sema metrikleri cikarildi", is_completed=True),
                models.TaskChecklistItem(task_id=t1.id, content="BIRD karmasik JOIN ornekleri secildi", is_completed=True),
            ])
            db.add(models.TaskComment(
                task_id=t1.id,
                user_id=researcher1.id,
                content="Ilk 50 sorgu uzerinde sema karmaşıklık siniflandirmasi tamamlandi.",
            ))
            db.commit()

        t2 = db.query(models.Task).filter_by(project_id=project.id, title="Prompt Muhendisligi ve Deney Duzenegi").first()
        if not t2:
            t2 = models.Task(
                project_id=project.id,
                title="Prompt Muhendisligi ve Deney Duzenegi",
                description="Zero-shot ve Few-shot schema pruning deneylerinin calistirilmasi.",
                expected_output="Execution Accuracy karsilastirma tablosu",
                status="in_progress",
                priority="high",
                due_date=date(2026, 12, 15),
                assignee_id=researcher2.id,
                created_by=supervisor.id,
            )
            db.add(t2)
            db.commit()
            db.refresh(t2)

            db.add(models.TaskDependency(task_id=t2.id, depends_on_task_id=t1.id))
            db.add(models.Task(
                project_id=project.id,
                parent_task_id=t2.id,
                title="Hata Turleri Siniflandirmasi (JOIN / Hallucination)",
                description="Basarisiz SQL ciktilarinin hata kategorilerine ayrilmasi.",
                status="todo",
                priority="medium",
                assignee_id=researcher1.id,
                created_by=supervisor.id,
            ))
            db.commit()

        # 4. Faz 5: Teslim, Inceleme ve Toplanti
        sub = db.query(models.Submission).filter_by(task_id=t1.id).first()
        if not sub:
            sub = models.Submission(
                task_id=t1.id,
                submitted_by=researcher1.id,
                version=1,
                content_url="https://acadflow.edu.tr/files/literatur-raporu-v1.pdf",
                notes="Spider ve BIRD karsilastirma tablolari eklendi.",
                status="approved",
            )
            db.add(sub)
            db.commit()
            db.refresh(sub)

            db.add(models.Review(
                submission_id=sub.id,
                reviewer_id=supervisor.id,
                decision="approved",
                score=95,
                feedback="Metodoloji ve sema siniflandirmasi cok net, ikinci faza gecilebilir.",
            ))
            db.commit()

        meeting = db.query(models.Meeting).filter_by(project_id=project.id, title="Haftalik Ilerleme ve Sprint Degerlendirmesi").first()
        if not meeting:
            db.add(models.Meeting(
                project_id=project.id,
                created_by=supervisor.id,
                title="Haftalik Ilerleme ve Sprint Degerlendirmesi",
                agenda="1. Literatur tesliminin incelenmesi\n2. Deney duzenegi gorev dagilimi",
                scheduled_at=datetime.now() + timedelta(days=2),
                location_or_link="Muhendislik Fakultesi B-204 / Online",
                notes="Bir sonraki toplantida ilk deney sonuclari sunulacak.",
            ))
            db.commit()

        print("=== DEMO VERISI HAZIR ===")
        print(f"Danisman ID (x-user-id): {supervisor.id} -> {supervisor.email}")
        print(f"Arastirmaci 1 ID (x-user-id): {researcher1.id} -> {researcher1.email}")
        print(f"Arastirmaci 2 ID (x-user-id): {researcher2.id} -> {researcher2.email}")
        print(f"Proje ID: {project.id} -> {project.title}")
    finally:
        db.close()


if __name__ == "__main__":
    run_seed()
