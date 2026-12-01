# AcadFlow - Akademik Proje, Gorev ve Arastirma Ekibi Yonetim Sistemi

AcadFlow; universite bunyesindeki arastirma projeleri, TUBITAK/BAP is paketleri, hiyerarsik gorev bagimliliklari, surum bazli cikti teslimleri, danisman degerlendirmeleri ve proje toplantilarini tek bir platformda yonetmek uzere gelistirilmis katmanli bir web uygulamasidir.

## Teknoloji Yigini
- **Backend:** Python 3, FastAPI, Uvicorn, SQLAlchemy ORM, Pydantic
- **Veritabani:** PostgreSQL 16 (localhost:5432)
- **Frontend:** React (Vite)

## Mimari ve Veritabani Modulleri
1. **Kullanici ve Hesap Yonetimi (users, password_reset_codes):** Danisman (supervisor) ve arastirmaci (researcher) rolleri, SHA-256 parola/kod guvenligi.
2. **Proje ve Uyelik Yonetimi (projects, project_members, project_invitations):** N:M ekip uyeligi, proje daveti ve rol tabanli erisim kontrolu.
3. **Gorev ve Bagimlilik Yonetimi (tasks, task_checklist_items, task_dependencies, task_comments):** Oz-referansli alt gorev hiyerarsisi, DFS tabanli dongusel bagimlilik engelleme ve Kanban durum yonetimi.
4. **Teslim, Inceleme ve Toplantilar (submissions, reviews, meetings):** Surumlu cikti teslimi, puanli danisman onayi/revizyon talebi ve toplanti gundemi/tutanak takibi.

## Kurulum ve Calistirma (Backend)
1. PostgreSQL servisini (port 5432) baslatin (docker start acadflow_postgres veya yerel PostgreSQL).
2. cd backend ve .env\Scripts\Activate.ps1 ile sanal ortami aktif edin.
3. python seed_demo.py komutu ile ornek demo verilerini yukleyin.
4. uvicorn main:app --reload --port 8000 ile API sunucusunu baslatin (http://localhost:8000/docs).
