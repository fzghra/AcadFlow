# AcadFlow Veri Modeli ve Veritabanı Tasarımı

## VT-01 İlişkisel Veritabanı Şeması ve Varlık İlişkileri

### Amaç
Akademik projelerin, araştırmacı rollerinin, görev dağılımlarının, teslim süreçlerinin ve şifre sıfırlama güvenlik adımlarının veri bütünlüğü (ACID) korunarak ilişkisel veritabanında modellenmesidir.

### Temel Varlıklar (Tablolar)
- **Users (Kullanıcılar):** Sisteme kayıtlı akademisyen ve araştırmacıların temel kimlik, iletişim ve parolalarının özetlenmiş (hashed) bilgilerini tutar.
- **PasswordResetCodes (Şifre Sıfırlama Kodları):** Parola sıfırlama taleplerinde üretilen tek kullanımlık doğrulama kodlarını SHA-256 ile özetlenmiş halde ve son kullanma süresiyle birlikte saklar.
- **Projects (Projeler):** Oluşturulan araştırma projelerinin başlık, tür, açıklama, hedef ve tarih bilgilerini barındırır.
- **ProjectMembers (Proje Üyeleri):** Kullanıcılar ile projeler arasındaki çoktan-çoğa (N-N) ilişkiyi çözen ve kullanıcının ilgili projedeki rolünü (Proje Yürütücüsü / Araştırmacı vb.) tanımlayan ara tablodur.
- **ProjectInvitations (Proje Davetleri):** Proje yürütücüsünün e-posta yoluyla gönderdiği davetlerin durumunu (Beklemede, Kabul Edildi, Reddedildi) takip eder.
- **Tasks, Submissions, Reviews, Meetings:** Proje içi görev atamaları, dosya/rapor teslimleri, akademik değerlendirmeler ve toplantı kayıtlarını yöneten çekirdek iş modülü tablolarıdır.

### İlişkisel Tasarım Kararları
1. **Çoktan-Çoğa (N-N) Üyelik Modeli:** Bir akademisyen birden fazla projede yer alabileceği ve aynı projede farklı yetkilere sahip olabileceği için rol bilgisi `Users` tablosunda değil, ara tablo olan `ProjectMembers` üzerinde tutulmuştur.
2. **Güvenlik Odaklı Veri Saklama:** Kullanıcı parolaları ve şifre sıfırlama doğrulama kodları veritabanında açık metin (plain-text) olarak tutulmaz; tek yönlü kriptografik özetleme (hashing) uygulanarak olası veri sızıntılarına karşı korunur.
3. **Kapsam Optimizasyonu:** Sistemin çekirdek akademik iş akışına odaklanmak amacıyla gereksiz finans/harcama tabloları veri modelinden çıkarılarak sade ve yüksek performanslı bir şema oluşturulmuştur.
