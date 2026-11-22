# AcadFlow Sistem ve Backend Mimari Tasarımı

## MT-01 Katmanlı Backend Mimarisi ve İletişim Akışı

### Amaç
AcadFlow platformunun frontend (React) ve veritabanı (PostgreSQL) arasındaki veri akışını güvenli, modüler ve genişletilebilir bir RESTful API mimarisiyle yönetmektir.

### Mimari Bileşenler
- **İstemci Katmanı (Frontend):** Kullanıcı etkileşimlerini yöneten ve backend'e JSON formatında HTTP istekleri gönderen arayüz katmanı.
- **Uygulama ve API Katmanı (FastAPI):** Gelen istekleri karşılayan, kimlik doğrulama ve rol bazlı yetkilendirme kontrollerini yapan sunucu katmanı.
- **Veri Erişim ve Kalıcılık Katmanı (SQLAlchemy + PostgreSQL):** Nesne-İlişkisel Eşleme (ORM) kullanarak veritabanı işlemlerini soyutlayan ve veri bütünlüğünü koruyan katman.

### Katmanlı Klasör Yapısı ve Sorumluluk Ayrımı (Separation of Concerns)
Backend mimarisi, bakım kolaylığı ve tek sorumluluk ilkesi (Single Responsibility Principle) gereği aşağıdaki katmanlara ayrılmıştır:

1. **Veri Modelleri Katmanı (`models`):** PostgreSQL tablolarının, sütun kısıtlamalarının ve ilişkilerin SQLAlchemy ORM sınıfları olarak tanımlandığı katman.
2. **Veri Doğrulama ve Sözleşme Katmanı (`schemas`):** Pydantic kullanılarak dış dünyadan gelen isteklerin (Request) doğrulandığı ve istemciye dönecek yanıtların (Response) filtrelendiği katman (örneğin şifre özetlerinin yanıt içinde dışarı sızmasının engellenmesi).
3. **Yönlendirme ve İş Mantığı Katmanı (`routers / endpoints`):** HTTP uç noktalarının tanımlandığı, yetki kontrollerinin yapıldığı ve veritabanı işlemlerinin tetiklendiği katman.
4. **Yardımcı Servisler Katmanı (`services`):** E-posta gönderimi (`email_service.py`) ve kriptografik özetleme (SHA-256 doğrulama kodu üretimi) gibi çekirdek iş mantığından bağımsız teknik işlemlerin izole edildiği katman.

### Temel Mimari Kararlar
- **Durumsuz (Stateless) API Tasarımı:** İstemci ve sunucu arasındaki her istek bağımsız olarak doğrulanır; bu sayede sistemin yatayda ölçeklenmesi kolaylaştırılmıştır.
- **Konteynerize Veritabanı Ortamı:** Geliştirme ve test süreçlerinde ortam bağımlılıklarını ortadan kaldırmak için PostgreSQL veritabanı Docker konteyneri (`acadflow_postgres`) üzerinde izole edilmiştir.
