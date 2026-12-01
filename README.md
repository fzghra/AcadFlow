 # AcadFlow - Akademik Proje, Görev ve Araştırma Ekibi Yönetim Sistemi

AcadFlow; üniversite bünyesindeki araştırma projelerini, TÜBİTAK/BAP iş paketlerini, hiyerarşik görev bağımlılıklarını, sürüm bazlı dosya ve çıktı teslimlerini, danışman değerlendirmelerini ve proje toplantılarını tek bir platformda yönetmek için geliştirilmiş katmanlı bir web uygulamasıdır.

## Teknoloji Yığını

- **Backend:** Python 3, FastAPI, Uvicorn, SQLAlchemy ORM, Pydantic
- **Veritabanı:** PostgreSQL 16 (`localhost:5432`)
- **Frontend:** React, TypeScript, Vite

## Mimari ve Veritabanı Modülleri

1. **Kullanıcı ve Hesap Yönetimi** (`users`, `password_reset_codes`): Danışman (`supervisor`) ve araştırmacı (`researcher`) rolleri; parola ve doğrulama kodu güvenliği.
2. **Proje ve Üyelik Yönetimi** (`projects`, `project_members`, `project_invitations`): Çoktan çoğa ekip üyeliği, proje davetleri ve proje bazlı rol tabanlı erişim kontrolü (RBAC).
3. **Görev ve Bağımlılık Yönetimi** (`tasks`, `task_checklist_items`, `task_dependencies`, `task_comments`): Öz-referanslı alt görev hiyerarşisi, DFS tabanlı döngüsel bağımlılık engelleme (`400`) ve Kanban durum akışı (`todo` → `in_progress` → `in_review` → `approved`).
4. **Teslim, İnceleme ve Toplantılar** (`submissions`, `reviews`, `meetings`): `backend/uploads` altında sürümlü dosya yükleme/indirme, eşzamanlı teslim çakışmalarını önleyen `(task_id, version)` veritabanı kısıtı (`409 Conflict`), yalnızca son sürümü ve `in_review` durumunda olan görevlerin incelenmesine yönelik kurallar ve toplantı gündemi/tutanak takibi.

## Kurulum ve Çalıştırma (Backend)

1. PostgreSQL servisini (`5432` portunda) başlatın:

	```powershell
	docker start acadflow_postgres
	```
