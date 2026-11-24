# Faz 3: Proje, davet ve üyelik ekranları

Güncelleme tarihi: 23 Kasım 2026

## Mevcut durum

Web arayüzünde proje oluşturma, önizleme, önizlemeyi düzenleme, kayıtlı projeleri listeleme, proje ayrıntıları, üyeler, davet oluşturma, gelen davetleri görüntüleme ve daveti kabul veya reddetme işlemleri uygulanmıştır.

Proje bilgileri API üzerinden kaydedilir ve liste sunucudan alınır. Başarılı davet kabulünden sonra proje listesi yenilenir. Henüz kabul edilmemiş bir davet üyelik olarak gösterilmez. Proje sahibi davet formunu görür; diğer proje rollerinde bu form gösterilmez. Sunucunun yanıtı işlem sonucunu belirler.

Formda başlık, tür, açıklama, hedefler ve tarihler alınır. Önizleme, Projeyi Kaydet düğmesine basılana kadar geçicidir. Proje sahibi sunucu tarafından atanır; oluşturma isteğine `owner_id` eklenmez.

Ekranlarda yükleniyor, boş liste, hata ve yeniden deneme durumları bulunur. İşlem sürerken ilgili düğmeler devre dışı bırakılır. Başarısız kayıtta bilgiler korunur. Başka kullanıcıya veya projeye geçilince eski okuma yanıtlarının yeni ekranı değiştirmesi önlenir.

## Kullanılan API'ler

Giriş yapan kullanıcının `id` değeri aşağıdaki yedi API çağrısında `X-User-Id` başlığıyla gönderilir:

| İşlem | API |
| --- | --- |
| Proje oluşturma | `POST /api/projects` |
| Üye olunan projeleri listeleme | `GET /api/projects` |
| Proje ayrıntıları | `GET /api/projects/{project_id}` |
| Proje üyeleri | `GET /api/projects/{project_id}/members` |
| Davet oluşturma | `POST /api/projects/{project_id}/invitations` |
| Gelen davetleri listeleme | `GET /api/invitations/me` |
| Daveti kabul veya reddetme | `POST /api/invitations/{invitation_id}/respond` |

Davet yanıtı `{"action":"accept"}` veya `{"action":"reject"}` olarak gönderilir. Davetteki proje rolü `researcher` veya `viewer` olabilir. Hesabın genel rolü ile her projedeki üyelik rolü ayrı değerlendirilir.

## Gerçek ortamda doğrulanan kontroller

Ekran görüntüsü, kullanıcı bildirimi ve veritabanı kontrolü ayrı kanıt türleri olarak kaydedilmiştir.

| Kontrol | Kanıt | Sonuç |
| --- | --- | --- |
| Form, geçerli önizleme, düzenlemede değerlerin korunması ve geçersiz tarih sırasının reddi | 21 Kasım 2026 kullanıcı testleri | Başarılı |
| Güncel backend'in Faz 3 dalına birleştirilmesi | 22 Kasım ekranı; `20687aa2` | Başarılı |
| Windows'ta kayıt/listeleme kodunun TypeScript ve Vite derlemesi | 22 Kasım ekranı; 24 modül, 211 ms | Başarılı |
| Davet ve üyelik kodunun eklenmesinden sonraki Windows derlemesi | 22 Kasım kullanıcı bildirimi | Başarılı |
| Swagger'dan başlangıç proje listesi | 22 Kasım ekranı; kullanıcı `1` | `200`, boş liste |
| Swagger'dan proje oluşturma | 22 Kasım ekranı | `201`; Web API Test Projesi, proje `1`, sahibi `1` |
| Webden kayıt ve sunucudaki projelerin listelenmesi | 22 Kasım ekranları ve PostgreSQL kontrolü | Proje `2` kaydedildi; iki kayıt doğrulandı |
| Proje ayrıntıları, üyeler ve sahibin davet formu | 22 Kasım ekranları | Başarılı |
| Yeni test hesabının kaydı | 22 Kasım Swagger ekranı | `201`; `davettest@example.com`, kullanıcı `2` |
| Gelen davetlerin boş durumu | 22 Kasım ekranı | Başarılı |
| Görüntüleyici davetinin gönderilmesi ve alıcının ekranına gelmesi | 22 Kasım ekranı; proje `2`, alıcı kullanıcı `2` | Başarılı |
| Davetin kabul edilmesi, proje ayrıntıları ve iki üyeye erişim | 22 Kasım ekranı ve 23 Kasım PostgreSQL kontrolü | Kullanıcı `2`, proje `2` içinde `viewer` |
| Görüntüleyicide davet formunun gösterilmemesi | 22 Kasım ekranı | Başarılı |
| Üye olmayan kullanıcının proje ayrıntılarına erişimi | 22 Kasım Swagger ekranı; kullanıcı `2`, proje `1` | `403`: Bu projeyi görüntüleme yetkiniz yok |
| Üye olmayan kullanıcının davet oluşturması | 22 Kasım Swagger ekranı; kullanıcı `2`, proje `1` | `403`: Sadece proje sahibi üye davet edebilir |
| Görüntüleyicinin davet oluşturması | Proje numarası `2` olarak düzeltildikten sonra 23 Kasım kullanıcı bildirimi | Beklenen `403` sonucu bildirildi |
| Araştırmacı davetinin reddedilmesi | 23 Kasım kullanıcı bildirimi ve PostgreSQL kontrolü | Proje `3` için `deneme@example.com` daveti `rejected`; ret sırasında üyelik oluşturulmadı |
| Reddedilen davetin yeniden gönderilip Araştırmacı olarak kabul edilmesi | 23 Kasım ekranı ve PostgreSQL kontrolü | Davet `3` kabul edildi; kullanıcı `1`, proje `3` içinde `researcher` |
| Yenileme ve yeniden giriş kontrolünden sonra Araştırmacı rolüyle proje ayrıntılarını görüntüleme | 23 Kasım kullanıcı testi ve 12.44 ekranı | Deneme2 projesinde Projedeki rolün: Araştırmacı görüntülendi; iki üye listelendi |
| Araştırmacıda davet formunun gösterilmemesi | 23 Kasım 12.44 ekranı ve kullanıcı düzeltmesi | Başarılı; üyeler bölümünden sonra dönüş düğmesi var, davet formu yok |

## 23 Kasım veritabanı kontrolü

| Proje | Kullanıcı | Projedeki rol |
| --- | --- | --- |
| `1` — Web API Test Projesi | `1` — deneme@example.com | `owner` |
| `2` — Web den kaydedilen proje | `1` — deneme@example.com | `owner` |
| `2` — Web den kaydedilen proje | `2` — davettest@example.com | `viewer` |
| `3` — Deneme2 | `1` — deneme@example.com | `researcher` |
| `3` — Deneme2 | `2` — davettest@example.com | `owner` |

Son kontrolde davet `1`, proje `2` için `viewer` rolünde ve `accepted`; davet `2`, proje `3` için `researcher` rolünde ve `rejected`; yeniden gönderilen davet `3`, proje `3` için `researcher` rolünde ve `accepted` durumundadır. Proje `3` içinde kullanıcı `1` için Araştırmacı üyeliği oluşmuştur. Önceki ret kaydı tarihçe olarak korunmuştur.

## Hazırlanan kod üzerindeki kontroller

Geçici ortamda TypeScript denetimi, kayıt/listeleme akışına ilişkin 26 kontrol ve ayrıntı/davet/üyelik akışına ilişkin 39 kontrol geçti. Rotalar, kullanıcı başlığı, istek gövdeleri, HTTP ve bağlantı hataları, iptal, boş tarihler, çift gönderimin önlenmesi, üyelik değişiminde liste yenileme ve kullanıcı değişiminde eski yanıtların yok sayılması denetlendi.

Bu kontroller simüle edilen HTTP yanıtlarıyla yapıldı. Mevcut `ProjectForm` bileşeninin arayüzüne uygun bir test bileşeni kullanıldı. Bunlar, yukarıdaki gerçek Windows ve API kontrollerinden ayrı değerlendirilir.

## Teslim işleri

- Güncellenen bu test belgesini ve son arayüz değişikliklerini Faz 3 dalına göndermek.
- Faz 3 değişikliklerini pull request üzerinden inceleyip birleştirmek.

## Backend ile ilgili açık noktalar

Backend geliştirmeleri ekip arkadaşı tarafından yürütülmektedir.

İncelenen backend kodunda `X-User-Id` ile belirtilen hesabın var ve aktif olduğu kontrol edilir. Bu başlık tek başına kullanıcı kimliğini kanıtlamaz; çağıran kişi başka bir kullanıcı kimliği gönderebilir. Testlerde belirtilen kullanıcı kimliğine göre üyelik ve rol denetimleri kontrol edilmiştir. Gerçek oturum doğrulamasının veya kimliğe bürünmeye karşı korumanın tamamlandığı sonucuna varılamaz.

Mevcut proje oluşturma davranışı aktif kullanıcıların proje oluşturmasına ve oluşturdukları projede sahibi olmalarına izin verir. Proje raporundaki akademik yönetici rolüyle sınırlı oluşturma koşulu backend ekibiyle netleştirilmelidir.

Bu açık noktalar, web ekranlarının uygulanmasından ve yukarıdaki akış testlerinden ayrı takip edilmelidir.
