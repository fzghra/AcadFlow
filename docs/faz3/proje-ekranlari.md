Faz 3: Proje ekranları

Güncelleme tarihi: 22 Kasım 2026

## Mevcut durum

Proje formu, önizleme, önizlemeyi düzenleme, gerçek kayıt ve kayıtlı projeleri listeleme akışı hazırdır. Başlık, tür, açıklama, hedefler ve tarihler alınır.

Giriş yapan kullanıcının `id` değeri, proje isteklerinde `X-User-Id` başlığıyla gönderilir. Proje sahibi bilgisi sunucu tarafından atanır; oluşturma isteğine `owner_id` eklenmez.

Önizleme, Projeyi Kaydet düğmesine basılana kadar geçicidir. Başarılı API yanıtından sonra proje listesi sunucudan yeniden alınır. Kaydedilen projeler veritabanında tutulur.

Liste ekranında yükleniyor, boş liste, hata ve yeniden deneme durumları bulunur. Kayıt sürerken düğmeler devre dışı bırakılır. Başarısız kayıtta önizleme ve düzenlenebilir bilgiler korunur. Sunucudan boş gelen tarih alanları Belirtilmedi olarak gösterilir.

## Gerçek ortamda doğrulanan kontroller

| Kontrol | Tarih | Sonuç |
| --- | --- | --- |
| Formun açılması, geçerli bilgilerle önizleme ve düzenlemede bilgilerin korunması | 21 Kasım 2026 | Başarılı |
| Bitiş tarihinin başlangıçtan önce olmasının reddedilmesi | 21 Kasım 2026 | Başarılı |
| Güncel backend'in Faz 3 dalına birleştirilmesi | 22 Kasım 2026 | Başarılı; birleştirme kaydı `20687aa2` |
| Swagger'dan `GET /api/projects`, `X-User-Id: 1` | 22 Kasım 2026 | `200`, başlangıçta boş liste |
| Swagger'dan `POST /api/projects`, `X-User-Id: 1` | 22 Kasım 2026 | `201`; Web API Test Projesi, `id: 1`, `owner_id: 1` |
| Windows'ta TypeScript ve Vite derlemesi | 22 Kasım 2026 | Başarılı; 24 modül, 211 ms |
| Webde giriş sonrası sunucudaki projenin listelenmesi | 22 Kasım 2026 | Web API Test Projesi görüntülendi |
| Web formundan yeni proje kaydı ve listenin yenilenmesi | 22 Kasım 2026 | Web den kaydedilen proje listede görüntülendi |
| Oluşturulan kayıtların PostgreSQL'de bulunması | 22 Kasım 2026 | İki kayıt doğrulandı; webden oluşturulan projenin kimliği `2`, sahibi `1` |

Webden oluşturulan test projesinin başlangıcı `2026-11-22`, bitişi `2027-01-22` olarak kaydedilmiştir.

## Hazırlanan kod üzerinde yapılan kontroller

Geçici kontrol ortamında TypeScript denetimi geçti. Yedi API çağrısının yolları, yöntemleri, kullanıcı başlığı ve istek gövdeleri simüle edilen HTTP yanıtlarıyla denetlendi. Liste, önizleme, kayıt, hata, yeniden deneme, boş tarihler, çift tıklamada tek istek gönderilmesi ve kullanıcı değişiminde eski yanıtların yok sayılması dahil 26 kontrol geçti.

Bu kontrollerde mevcut `ProjectForm` bileşeninin arayüzüyle uyumlu bir test bileşeni kullanıldı. Asıl Windows uygulamasındaki derleme ve yukarıdaki web kontrolleri ayrıca gerçekleştirildi. Henüz uygulanmayan davet ve üyelik ekranları için gerçek web testi yapılmış sayılmaz.

## Bekleyen işler

- Proje ayrıntıları ve üyeler ekranının API'ye bağlanması.
- Proje sahibinin davet göndermesi için arayüz.
- Kullanıcının gelen davetlerini görüntülemesi ve kabul veya reddetmesi.
- Davet kabulünden sonra proje listesinin ve üyeliğin güncellenmesi.
- Proje sahibi, araştırmacı, görüntüleyici ve üye olmayan kullanıcılarla gerçek erişim kontrolleri.
- Sayfayı yenileyip yeniden giriş yaparak kayıtların tekrar listelendiğinin ayrıca doğrulanması.

`projectService.ts` içinde yedi API'nin çağrıları hazırlanmıştır. Şu anda web arayüzünde proje oluşturma ve listeleme çağrıları kullanılmaktadır.

## Backend ile ilgili açık noktalar

Backend çalışmaları ekip arkadaşı tarafından geliştirilmektedir.

Mevcut backend, `X-User-Id` ile belirtilen hesabın var ve aktif olduğunu kontrol eder. Bu başlık tek başına kullanıcı kimliğini kanıtlamaz; çağıran kişi başka bir kullanıcı kimliği gönderebilir. Gerçek oturum doğrulaması tamamlanmadan kimlik güvenliğinin sağlandığı kabul edilmemelidir.

Mevcut proje oluşturma API'si, aktif kullanıcıların proje oluşturmasına ve oluşturdukları projede sahibi olmalarına izin verir. Proje raporundaki akademik yönetici rolüyle sınırlı oluşturma koşulu backend ekibiyle netleştirilmelidir.
