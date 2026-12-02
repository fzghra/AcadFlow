# Rapor API'si

`GET /api/reports/overview`

Kimlik başlığı: mevcut API ile aynı `X-User-Id`. İsteğe bağlı `project_id`, pozitif tam sayı. Parametre yoksa üye olunan projeler toplanır. Yanıt: 200; geçersiz/pasif kullanıcı 401/403; erişilemeyen proje 403; geçersiz filtre 422.

Yanıtta `generated_at` UTC zaman damgası, `as_of_date` Türkiye tarihi, `report_timezone`, `selected_project_id`, filtre seçenekleri olan `available_projects`, filtreli `projects`, `project_count`, `totals`, `recent_activity` ve `overdue_tasks` bulunur. `totals` ve her proje satırında `tasks`, `submissions`, `meetings`, `completion_percent` vardır. Alanların tam şeması çalışan `/openapi.json` içinde `OverviewResponse` altında yer alır.

Bütün sayaçlar tek SQL ifadesinde hesaplanır. Teslim geçmişi, son sürümler ve toplantılar önce ayrı gruplanır; birleşimler satırları çoğaltmaz. Genel rapor toplam dört okuma sorgusu kullanır; proje başına ek sorgu çalıştırılmaz. Etkinlik ve geciken listeleri ayrı sınırlı sorgulardır ve aynı üyelik kapsamını tekrar uygular.

`backend/main.py`, `register_report_routes(app, get_current_user, get_db)` çağrısıyla bu adresi kaydeder. Önceki API adresleri ve şemaları değiştirilmez.
