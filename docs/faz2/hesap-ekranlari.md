# Faz 2 - Kullanıcı Hesapları ve Web Ekranları

## Kullanıcı bilgileri

Bu alanlar başlangıç taslağıdır. Alan adları ve kurallar,
hesap API'lerini geliştiren ekip arkadaşıyla netleştirilecektir.

| Alan | Amacı | Kim belirler? |
| --- | --- | --- |
| id | Kullanıcıyı benzersiz olarak tanımlar. | Sistem |
| full_name | Kullanıcının adını ve soyadını tutar. | Kullanıcı |
| email | Hesaba giriş ve hesap iletişimi için kullanılır. | Kullanıcı |
| is_active | Hesabın kullanıma açık olup olmadığını belirtir. | Sunucudaki hesap yönetimi |
| created_at | Hesabın oluşturulma zamanını tutar. | Sistem |

## Parola ile ilgili kurallar

- Kullanıcı giriş ekranında e-posta adresini ve parolasını girer.
- Parolanın kendisi veritabanında saklanmaz. Güvenli parola
  özeti oluşturulması sunucu tarafında uygulanır.
- Parola ve parola özeti, profil API'sinin yanıtında gönderilmez.
- Profil ekranında parola gösterilmez.






## Ekran 1 - Giriş

### Amaç

Kullanıcının e-posta adresi ve parolasıyla hesabına
giriş yapmasını sağlamak.

### Ekran taslağı

    AcadFlow

    E-posta: [                         ]
    Parola:  [                         ]

    [ Giriş Yap ]

    Parolamı Unuttum

### Alanlar

- E-posta: Zorunludur ve e-posta biçiminde olmalıdır.
- Parola: Zorunludur. Yazılan karakterler gizlenir.

### İşlem adımları

1. Kullanıcı e-posta adresini ve parolasını girer.
2. Giriş Yap düğmesine basar.
3. Boş alanlar ve e-posta biçimi ekranda kontrol edilir.
4. Bilgiler, giriş API'sine gönderilir.
5. Sunucu, hesabı ve parolayı doğrular.
6. Başarılı girişte kullanıcı Projeler ekranına yönlendirilir.

### Ekranın göstereceği durumlar

- Boş alan varsa ilgili alanın altında açıklama gösterilir.
- E-posta biçimi geçersizse düzeltme mesajı gösterilir.
- İstek sürerken "Giriş yapılıyor..." bilgisi gösterilir.
- İstek sürerken Giriş Yap düğmesi devre dışı bırakılır.
- Giriş bilgileri yanlışsa "E-posta veya parola hatalı."
  mesajı gösterilir.
- Sunucuya ulaşılamazsa "Sunucuya ulaşılamadı.
  Lütfen tekrar deneyin." mesajı gösterilir.

### Parola sıfırlama bağlantısı

Parolamı Unuttum bağlantısı, parola sıfırlama
isteği ekranını açar.

### API bağlantısı

Giriş isteğinin adresi ve gönderilecek verinin biçimi,
hesap API'sini geliştiren ekip arkadaşıyla netleştirilecektir.







## Ekran 2 - Profil

### Amaç

Giriş yapan kullanıcının kendi hesap bilgilerini
görmesini ve adını, soyadını güncellemesini sağlamak.

### Ekran taslağı

    Profilim

    Ad Soyad:      [                         ]
    E-posta:       kullanıcının e-posta adresi
    Üyelik Tarihi: hesabın oluşturulma tarihi

    [ Kaydet ]

### Alanlar

- Ad Soyad: Düzenlenebilir ve boş bırakılamaz.
- E-posta: Bu taslakta yalnızca görüntülenir.
- Üyelik Tarihi: Yalnızca görüntülenir.
- Parola ve parola özeti profil ekranında gösterilmez.

### İşlem adımları

1. Kullanıcı Profilim ekranını açar.
2. Kendi profil bilgileri API'den alınır.
3. Bilgiler ekranda gösterilir.
4. Kullanıcı adını ve soyadını düzenler.
5. Kaydet düğmesine basar.
6. Güncelleme isteği API'ye gönderilir.
7. Sunucu bilgileri doğrular ve kaydeder.
8. Başarılı işlemde güncel bilgiler gösterilir.

### Ekranın göstereceği durumlar

- Bilgiler alınırken "Profil yükleniyor..." gösterilir.
- Ad Soyad boşsa alanın altında açıklama gösterilir.
- Kayıt sürerken Kaydet düğmesi devre dışı bırakılır.
- Başarılı işlemde "Profil güncellendi." gösterilir.
- Kayıt başarısızsa açıklayıcı hata mesajı gösterilir.
- Giriş oturumu geçersizse kullanıcı giriş ekranına yönlendirilir.

### API bağlantısı

Sunucu, hangi kullanıcının profilinin okunacağını ve
güncelleneceğini giriş yapan kişinin kimliğinden belirler.

Profil görüntüleme ve güncelleme API'lerinin adresleri,
hesap API'lerini geliştiren ekip arkadaşıyla netleştirilecektir.
























## Ekran 3 - Parola Sıfırlama

### Amaç

Parolasını unutan kullanıcının e-posta adresine gönderilen
bağlantı üzerinden yeni parola belirlemesini sağlamak.

### Adım 1 - Bağlantı isteme

    Parolamı Unuttum

    E-posta: [                            ]

    [ Sıfırlama Bağlantısı İste ]

    Giriş Ekranına Dön

1. Kullanıcı e-posta adresini girer.
2. E-posta biçimi kontrol edilir ve API'ye istek gönderilir.
3. Hesap kayıtlıysa sunucu sıfırlama bağlantısı gönderir.
4. Ekranda her iki durumda da aynı mesaj gösterilir:
   "Bu adresle kayıtlı bir hesap varsa parola sıfırlama
   bağlantısı gönderilecektir."

### Adım 2 - Yeni parola belirleme

    Yeni Parola Belirle

    Yeni Parola:        [                 ]
    Yeni Parola Tekrar: [                 ]

    [ Parolayı Güncelle ]

1. Kullanıcı e-postadaki sıfırlama bağlantısını açar.
2. Yeni parolasını iki alana da yazar.
3. Alanların dolu ve parolaların aynı olduğu kontrol edilir.
4. Yeni parola ve bağlantıdaki doğrulama bilgisi API'ye gönderilir.
5. Sunucu bağlantının geçerli, süresi dolmamış ve kullanılmamış
   olduğunu, ayrıca parolanın belirlenen kurallara uyduğunu denetler.
6. Parolanın güvenli özeti kaydedilir ve bağlantı kullanılmış sayılır.
7. Başarı mesajı gösterilir ve kullanıcı giriş ekranına yönlendirilir.

### Ekranın göstereceği durumlar

- Boş veya hatalı alanların altında açıklama gösterilir.
- İki parola farklıysa "Parolalar eşleşmiyor." gösterilir.
- İstek sürerken işlem düğmesi devre dışı bırakılır.
- Geçersiz, süresi dolmuş veya kullanılmış bağlantıda
  yeni sıfırlama bağlantısı isteme seçeneği sunulur.
- Başarılı güncellemede "Parolanız güncellendi." gösterilir.
- Sunucuya ulaşılamazsa tekrar deneme mesajı gösterilir.

### API bağlantısı

Bağlantı isteme ve parolayı güncelleme ayrı API işlemleridir.
Adresler, parola kuralları ve bağlantının geçerlilik süresi,
hesap API'lerini geliştiren ekip arkadaşıyla netleştirilecektir.