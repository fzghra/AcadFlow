# Faz 2 - Kullanıcı Hesapları ve Web Ekranları

Güncelleme: 21 Kasım 2026

## Mevcut durum

React ve TypeScript ile geliştirilen giriş, profil ve parola
sıfırlama ekranları FastAPI hesap API'lerine bağlandı.

Kullanıcı ve parola sıfırlama bilgileri PostgreSQL'de tutuluyor.
Frontend'deki sabit demo kullanıcı, demo parola ve 123456
sıfırlama kodu kaldırıldı.

## Kullanıcı bilgileri

| Alan | Amacı | Web ekranındaki kullanımı |
| --- | --- | --- |
| id | Kullanıcıyı benzersiz olarak tanımlar. | Profil güncelleme isteğinde kullanılır. |
| full_name | Kullanıcının adını ve soyadını tutar. | Görüntülenir ve düzenlenebilir. |
| email | Hesaba giriş ve hesap iletişimi için kullanılır. | Girişte kullanılır; profilde yalnızca görüntülenir. |
| role | Kullanıcının rolünü belirtir. | API yanıtında bulunur; mevcut web ekranında gösterilmez. |
| is_active | Hesabın kullanıma açık olup olmadığını belirtir. | Backend giriş sırasında kontrol eder. |
| created_at | Hesabın oluşturulma zamanını tutar. | API yanıtında bulunur; Profil ekranında Türkiye saatine göre, yalnızca görüntülenir. |

Parola ve parola özeti, kullanıcı bilgisi döndüren API
yanıtlarında ve profil ekranında gösterilmez.

## Hesap API'leri

| İşlem | Yöntem ve adres | İstek alanları |
| --- | --- | --- |
| Kayıt | POST /api/accounts/register | full_name, email, password, isteğe bağlı role |
| Giriş | POST /api/accounts/login | email, password |
| Kullanıcı bilgisi | GET /api/accounts/{user_id} | Adresteki user_id |
| Profil güncelleme | PUT /api/accounts/{user_id} | Adresteki user_id ve JSON içinde full_name |
| Sıfırlama kodu isteme | POST /api/accounts/forgot-password | email |
| Yeni parola kaydetme | POST /api/accounts/reset-password | email, reset_code, new_password |

reset_code bir metin alanıdır. Baştaki ve sondaki boşluklar
temizlenir; web servisi altı rakam girilmesini kontrol eder.

password_repeat yalnızca frontend'de kontrol edilir;
API'ye gönderilmez.

Kayıt ve kullanıcı bilgisi getirme uçları Swagger üzerinden
test edildi. Mevcut web profil ekranı, giriş API'sinin
döndürdüğü kullanıcı bilgilerini kullanır.

## Ekran 1 - Giriş

### Amaç

Kullanıcının kayıtlı e-posta adresi ve parolasıyla giriş yapması.

### Ekran

    AcadFlow

    E-posta: [                         ]
    Parola:  [                         ]

    [ Giriş Yap ]
    [ Parolamı Unuttum ]

### İşlem adımları

1. Kullanıcı e-posta adresini ve parolasını girer.
2. Zorunlu alanlar ve e-posta biçimi tarayıcı tarafından kontrol edilir.
3. Giriş Yap düğmesi POST /api/accounts/login isteğini gönderir.
4. Backend kullanıcıyı, parolayı ve hesabın aktifliğini kontrol eder.
5. Başarılı yanıtın ardından Profilim ekranı açılır.

### Gösterilen durumlar

- İstek sürerken "Giriş yapılıyor…" gösterilir.
- İşlem düğmeleri istek boyunca devre dışı bırakılır.
- Yanlış bilgilerde "E-posta veya parola hatalı." gösterilir.
- Backend'e ulaşılamazsa bağlantı hatası gösterilir.
- Parolamı Unuttum düğmesi sıfırlama isteği ekranını açar.

## Ekran 2 - Profil

### Amaç

Giriş yapan kullanıcının hesap bilgilerini görüntülemesi
ve adını, soyadını güncellemesi.


### Ekran

    Profilim

    Ad soyad: [                         ]
    E-posta:  kullanıcının e-posta adresi
    Üyelik tarihi: [Kayıt tarihi]

    [ Değişiklikleri Kaydet ]
    [ Çıkış Yap ]

### İşlem adımları

1. Giriş yanıtından gelen ad soyad ve e-posta görüntülenir.
2. Kullanıcı adını ve soyadını düzenler.
3. Boş veya yalnızca boşluk içeren ad frontend'de reddedilir.
4. PUT /api/accounts/{user_id} isteği gönderilir.
5. İstek gövdesinde yalnızca full_name bulunur.
6. Backend değişikliği kaydeder ve güncel kullanıcıyı döndürür.
7. Ekranda "Profilin güncellendi." mesajı gösterilir.

### Gösterilen durumlar

- Kayıt sırasında "Kaydediliyor…" gösterilir.
- Ad alanı ve işlem düğmeleri kayıt boyunca devre dışıdır.
- API hataları ekranda gösterilir.
- E-posta mevcut ekranda düzenlenmez.
- Çıkış Yap, arayüzde tutulan kullanıcı bilgisini temizler
  ve giriş ekranını açar.

Kullanıcı bilgisi React state içinde tutulur.
Sayfa yenilendiğinde yeniden giriş yapılması gerekir.

## Ekran 3 - Parola Sıfırlama

### Amaç

Kullanıcının sunucunun ürettiği altı haneli doğrulama koduyla
yeni parola belirlemesi.

### Adım 1 - Kod isteme

    Parolanı sıfırla

    E-posta: [                            ]

    [ Sıfırlama İsteği Gönder ]
    [ Yeni Parola Belirle ]
    [ Giriş Ekranına Dön ]

1. Kullanıcı kayıtlı e-posta adresini girer.
2. POST /api/accounts/forgot-password isteği gönderilir.
3. Backend yeni bir kod üretir ve kodun özetini veritabanına kaydeder.
4. Önceki kullanılmamış kodlar geçersizleştirilir.
5. Başarılı istekten sonra Yeni Parola Belirle düğmesi görünür.
6. E-posta alanı değiştirilirse önceki mesaj ve geçiş düğmesi temizlenir.

SMTP ayarları mevcutsa kod e-posta ile gönderilir.

Yerel test ortamında delivery değeri console_dev olur.
Bu durumda gerçek e-posta gönderilmez; kod backend
terminalindeki en son DEV EMAIL satırında gösterilir.
API yanıtında da reset_code alanı bulunur.

Frontend, console_dev yanıtında kullanıcıya kodu
backend terminalinden alabileceğini açıklar.

### Adım 2 - Yeni parola belirleme

    Yeni parola belirle

    Sıfırlama kodu:     [                 ]
    Yeni parola:       [                 ]
    Yeni parola tekrar:[                 ]

    [ Parolayı Güncelle ]
    [ Yeni Sıfırlama İsteği Oluştur ]
    [ Giriş Ekranına Dön ]

1. Kullanıcı son istekte üretilen altı haneli kodu girer.
2. Yeni parolasını iki alana da yazar.
3. Alanların doluluğu, kod biçimi ve parolaların eşleşmesi kontrol edilir.
4. POST /api/accounts/reset-password isteği gönderilir.
5. Backend kodun kullanıcıya ait, kullanılmamış ve süresi dolmamış olduğunu kontrol eder.
6. Yeni parola özeti kaydedilir ve kod kullanılmış olarak işaretlenir.
7. Başarı mesajı gösterilir; kullanıcı düğmeyle giriş ekranına döner.

### Kurallar ve durumlar

- Kod 15 dakika geçerlidir ve tek kullanımlıktır.
- İki parola farklıysa "Parolalar eşleşmiyor." gösterilir.
- Boş veya yalnızca boşluk içeren yeni parola frontend'de reddedilir.
- Geçersiz, süresi dolmuş veya kullanılmış kod için API hata mesajı gösterilir.
- Yeni Sıfırlama İsteği Oluştur düğmesi kod isteme ekranına döndürür.
- İstek sürerken işlem ve dönüş düğmeleri devre dışıdır.
- Başarılı işlemden sonra form gizlenir ve başarı mesajı gösterilir.

## Yerel test ortamı

- PostgreSQL, Mac üzerinde Docker ile çalıştırıldı.
- FastAPI ve React uygulaması Windows/Parallels üzerinde çalıştırıldı.
- Bu kurulumda Windows, Mac'teki PostgreSQL'e 10.211.55.2:5432 üzerinden bağlandı.
- Backend bağlantı adresi DATABASE_URL ortam değişkeninden alınır.
- Windows ARM64 test ortamında PostgreSQL sürücüsü olarak pg8000 kullanıldı.
- Backend adresi http://127.0.0.1:8000 olarak kullanıldı.
- Frontend Vite ile çalıştırıldı.
- Backend ve frontend ayrı terminal oturumlarında açık tutuldu.
- Frontend API adresi VITE_API_BASE_URL ile değiştirilebilir.
  Değişken verilmezse http://127.0.0.1:8000 kullanılır.

## Doğrulanan işlev testleri

Testler 20–21 Kasım 2026 tarihlerinde gerçekleştirildi.

| Senaryo | Ortam | Sonuç |
| --- | --- | --- |
| Yeni hesap oluşturma | Swagger | 201; kullanıcı oluşturuldu. |
| Doğru bilgilerle giriş | Swagger | 200; kullanıcı bilgileri döndü. |
| Yanlış parolayla giriş | Swagger | 401; hata mesajı döndü. |
| Profil adını güncelleme ve yeniden okuma | Swagger | PUT ve GET işlemleri 200 döndü; yeni ad okundu. |
| Gerçek hesapla giriş | Web | Profil ekranı API'den gelen bilgilerle açıldı. |
| Profil adını kaydetme, çıkış ve yeniden giriş | Web | Güncel adın kalıcı olduğu doğrulandı. |
| Sıfırlama kodu isteme | Swagger ve web | Kod üretildi; yerel test mesajı ve terminal kodu görüldü. |
| Geçerli kodla parola sıfırlama | Web | Parolanın güncellendiği mesajı gösterildi. |
| Kullanılmış kodu yeniden gönderme | Swagger | 400; kod reddedildi. |
| Yeni parolayla giriş | Web | Profil ekranı açıldı. |
| Önceki parolayla giriş | Web | Hata mesajı gösterildi; giriş reddedildi. |
| Üyelik tarihi gösterimi | Web | Başarılı: Profilde 20.11.2026 olarak görüntülendi. |

Gerçek SMTP ile e-posta teslimi bu yerel testte doğrulanmadı.
Kodun 15 dakikalık süresi backend'de tanımlıdır;
süre sınırı ayrıca kontrollü bir testle doğrulanmalıdır.

## Takip edilecek maddeler

### Backend güvenliği

- Giriş API'si henüz token veya sunucu oturumu üretmiyor.
- Profil okuma ve güncellemede kullanıcının yalnızca kendi
  hesabına erişmesini sağlayan yetkilendirme tamamlanmalı.
- Mevcut parola özeti SHA-256 ile oluşturuluyor.
  Parola saklama yöntemi güçlendirilmeli.
- Kayıtta rol ataması ve sunucu tarafındaki alan kontrolleri güçlendirilmeli.
- Sıfırlama istekleri ve kod denemeleri için sınırlar eklenmeli.
- Kayıtlı olmayan e-posta adresinde mevcut API 404 döndürüyor.
  İlk taslaktaki ortak bilgilendirme yanıtı henüz uygulanmadı.
- Gerçek e-posta gönderimi için SMTP ayarlanıp teslim testi yapılmalı.

### İlk taslaktan kalan arayüz maddeleri

- Üyelik tarihi API yanıtında bulunuyor;Profil ekranında Türkiye saatine göre, yalnızca görüntülenir.
- Giriş sonrası Projeler ekranına yönlendirme henüz uygulanmadı.
  Mevcut hesap akışında Profilim ekranı açılıyor.