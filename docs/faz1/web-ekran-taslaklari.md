# AcadFlow Web Ekran Taslakları

## Ekran 1 Projeler

### Kullanıcı

Akademisyen

### Amaç

Projeleri listelemek, aramak, filtrelemek,
yeni proje oluşturmak ve mevcut projeleri açmaktır.

### Yerleşim taslağı

```text
+--------------+-----------------------------------------------------+
| AcadFlow     | Projeler                            [Yeni Proje]    |
|              |                                                     |
| Panel        | Ara [...........]  Tür [Tümü]  Durum [Tümü]          |
| Projeler     |                                                     |
| Görevler     | Proje adı          Tür     Durum      İşlem          |
| Teslimler    | --------------------------------------------------- |
| Toplantılar  | Literatür Projesi   BAP     Aktif      [Aç] [...]     |
| Dosyalar     | Tez Çalışması      Tez     Aktif      [Aç] [...]     |
| Duyurular    |                                                     |
| Raporlar     |                                                     |
+--------------+-----------------------------------------------------+
```

Tablodaki proje adları taslağı açıklayan örnek verilerdir.

### Ekrandaki işlemler

1. Ekran açıldığında projeler sunucudan alınır ve listelenir.
2. Arama alanıyla proje adına göre arama yapılır.
3. Tür ve durum alanlarıyla liste filtrelenir.
4. Yeni Proje düğmesi proje oluşturma formunu açar.
5. Aç düğmesi ilgili projenin ayrıntı ekranını açar.
6. Üç nokta menüsünden proje arşivleme işlemi başlatılır.

### Ekranın göstereceği durumlar

- Veriler alınırken yükleniyor bilgisi gösterilir.
- Liste boşsa proje bulunmadığı açıklanır.
- İstek başarısız olursa hata ve yeniden deneme seçeneği gösterilir.

### İlgili kullanım senaryosu

KS-01 Proje oluşturma ve görev atama














## Ekran 2 Yeni Proje Oluşturma

### Kullanıcı

Akademisyen

### Amaç

Yeni bir akademik projenin bilgilerini girerek
projeyi sisteme kaydetmektir.

### Ekrana ulaşma

Projeler ekranındaki Yeni Proje düğmesine tıklanır.

### Yerleşim taslağı

```text
+--------------+-----------------------------------------------------+
| AcadFlow     | Yeni Proje Oluşturma                                |
|              |                                                     |
| Panel        | Proje başlığı                                       |
| Projeler     | [.................................................] |
| Görevler     |                                                     |
| Teslimler    | Proje türü                                          |
| Toplantılar  | [Seçiniz........................................▼]  |
| Dosyalar     |                                                     |
| Duyurular    | Açıklama                                            |
| Raporlar     | [.................................................] |
|              | [.................................................] |
|              |                                                     |
|              | Hedefler                                            |
|              | [.................................................] |
|              | [.................................................] |
|              |                                                     |
|              | Başlangıç tarihi          Bitiş tarihi               |
|              | [...................]     [...................]     |
|              |                                                     |
|              | Durum                                               |
|              | [Seçiniz........................................▼]  |
|              |                                                     |
|              |                            [Vazgeç] [Projeyi Kaydet] |
+--------------+-----------------------------------------------------+
```

### Form alanları

- Proje başlığı, projenin adını belirtir.
- Proje türü, TÜBİTAK, BAP, tez, lisans veya bağımsız
  araştırma gibi çalışma türünü belirtir.
- Açıklama, projenin konusunu ve kapsamını açıklar.
- Hedefler, proje sonunda ulaşılmak istenen sonuçları belirtir.
- Başlangıç ve bitiş tarihleri, planlanan çalışma aralığını belirtir.
- Durum, projenin güncel aşamasını belirtir.

### Ekrandaki işlemler

1. Akademisyen proje bilgilerini forma girer.
2. Projeyi Kaydet düğmesine tıklar.
3. Form bilgileri sunucuya gönderilir.
4. Sunucu kullanıcının proje oluşturma yetkisini
   ve gönderilen bilgileri kontrol eder.
5. Bilgiler uygunsa proje veritabanına kaydedilir.
6. Kullanıcıya başarı mesajı gösterilir.
7. Oluşturulan proje Projeler listesinde görüntülenir.
8. Vazgeç düğmesi Projeler ekranına dönmeyi sağlar.

### Ekranın göstereceği durumlar

- Kayıt sırasında işlem sürüyor bilgisi gösterilir.
- Geçersiz bilgiler ilgili alanın yanında açıklanır.
- Yetkisiz işlem için erişim hatası gösterilir.
- Sunucuya ulaşılamazsa bağlantı hatası gösterilir.
- Başarılı kayıt sonrasında onay mesajı gösterilir.

### Planlanan API işlemi

POST /projects

Bu istek, formdaki bilgilerle yeni bir proje
oluşturulmasını sunucudan ister.

### İlgili kullanım senaryosu

KS-01 Proje oluşturma ve görev atama
















## Ekran 3 Proje Ayrıntısı

### Kullanıcı

Akademisyen

### Amaç

Seçilen projenin bilgilerini, ekibini ve görevlerini
görüntülemek, üye davet etmek ve görev oluşturmayı başlatmaktır.

### Ekrana ulaşma

Projeler listesindeki ilgili projenin Aç düğmesine tıklanır.

### Yerleşim taslağı

```text
+--------------+-----------------------------------------------------+
| AcadFlow     | Proje Ayrıntısı                                     |
|              |                                                     |
| Panel        | Literatür Projesi                                   |
| Projeler     | Tür [BAP]                   Durum [Aktif]            |
| Görevler     |                                                     |
| Teslimler    | Açıklama                                            |
| Toplantılar  | Projenin konusu ve kapsamı burada gösterilir.        |
| Dosyalar     |                                                     |
| Duyurular    | Hedefler                                            |
| Raporlar     | Projenin hedefleri burada gösterilir.                |
|              |                                                     |
|              | Başlangıç [...]             Bitiş [...]              |
|              |                                                     |
|              | Ekip                              [Üye Davet Et]    |
|              | Üye                         Rol                     |
|              | Araştırmacı 1               Araştırmacı             |
|              |                                                     |
|              | Görevler                          [Yeni Görev]      |
|              | Görev            Sorumlu          Durum             |
|              | Kaynak taraması  Araştırmacı 1    Devam Ediyor [Aç] |
|              |                                                     |
|              | [Projelere Dön]                                     |
+--------------+-----------------------------------------------------+
```

Gösterilen proje, üye ve görev bilgileri örnek verilerdir.

### Ekrandaki bilgiler

- Projenin başlığı, türü, açıklaması ve hedefleri
- Başlangıç ve bitiş tarihleri
- Projenin güncel durumu
- Proje üyeleri ve rolleri
- Projeye bağlı görevler, sorumluları ve durumları

### Ekrandaki işlemler

1. Seçilen projenin bilgileri sunucudan alınır.
2. Projeye bağlı üyeler ve görevler listelenir.
3. Üye Davet Et düğmesi davet formunu açar.
4. Akademisyen e-posta adresini girerek davet gönderir.
5. Davet kabul edildiğinde kullanıcının proje üyeliği oluşur.
6. Yeni Görev düğmesi görev oluşturma formunu açar.
7. Görev listesindeki Aç düğmesi görev ayrıntısını açar.
8. Projelere Dön düğmesi proje listesine döner.

### Ekranın göstereceği durumlar

- Bilgiler alınırken yükleniyor bilgisi gösterilir.
- Ekip boşsa üye davet etme yönlendirmesi gösterilir.
- Görev listesi boşsa görev oluşturma yönlendirmesi gösterilir.
- Yetkisiz erişim için erişim hatası gösterilir.
- Proje bulunamazsa açıklayıcı mesaj gösterilir.

### Planlanan API işlemleri

- GET /projects/{project_id}
  Seçilen projenin bilgilerini getirir.

- GET /projects/{project_id}/members
  Seçilen projenin üyelerini getirir.

- GET /projects/{project_id}/tasks
  Seçilen projenin görevlerini getirir.

### İlgili kullanım senaryosu

KS-01 Proje oluşturma ve görev atama

















## Ekran 4 Görev Ayrıntısı

### Kullanıcı

Akademisyen

### Amaç

Bir görevin bilgilerini, ilerlemesini ve teslim
geçmişini görüntülemektir.

### Ekrana ulaşma

Proje ayrıntısındaki görev listesinden ilgili
görevin Aç düğmesine tıklanır.

### Yerleşim taslağı

```text
+--------------+-----------------------------------------------------+
| AcadFlow     | Görev Ayrıntısı                    [Görevi Düzenle] |
|              |                                                     |
| Panel        | Görev [Kaynak taraması]                             |
| Projeler     | Proje [Literatür Projesi]                            |
| Görevler     |                                                     |
| Teslimler    | Sorumlu [Araştırmacı 1]       Öncelik [Yüksek]       |
| Toplantılar  | Son tarih [...]                                     |
| Dosyalar     | Durum [İnceleme Bekliyor]                            |
| Duyurular    |                                                     |
| Raporlar     | Açıklama                                            |
|              | Görevde yapılacak çalışma burada gösterilir.        |
|              |                                                     |
|              | Beklenen çıktı                                      |
|              | Teslim edilmesi beklenen çalışma açıklanır.          |
|              |                                                     |
|              | Kontrol listesi                                     |
|              | [x] Kaynakları topla                                |
|              | [x] Kaynakları değerlendir                          |
|              |                                                     |
|              | Alt görevler ve bağımlılıklar                        |
|              | İlgili görev bağlantıları burada gösterilir.         |
|              |                                                     |
|              | Teslim geçmişi                                      |
|              | v1   Revizyon istendi                 [İncele]      |
|              | v2   İnceleme bekliyor                 [İncele]      |
|              |                                                     |
|              | Yorumlar                                            |
|              | [Yorum yaz.......................................] |
|              |                                     [Yorum Gönder]  |
|              |                                                     |
|              | [Projeye Dön]                                       |
+--------------+-----------------------------------------------------+
```

Gösterilen görev, proje, kontrol listesi ve
teslim bilgileri örnek verilerdir.

### Ekrandaki bilgiler

- Görevin başlığı ve bağlı olduğu proje
- Sorumlu kişi, öncelik, son tarih ve durum
- Açıklama ve beklenen çıktı
- Kontrol listesi ve tamamlanan adımlar
- Alt görevler ve görev bağımlılıkları
- Teslim sürümleri ve inceleme durumları
- Göreve yazılan yorumlar

### Ekrandaki işlemler

1. Görev bilgileri sunucudan alınır.
2. Kontrol listesi, görev bağlantıları ve yorumlar gösterilir.
3. Teslim sürümleri geçmiş sırasıyla listelenir.
4. Bir teslimin İncele düğmesi, seçilen sürümün
   inceleme ekranını açar.
5. Görevi Düzenle düğmesi görev bilgilerini
   güncelleme formunu açar.
6. Yorum Gönder düğmesi yazılan yorumu göreve ekler.
7. Projeye Dön düğmesi bağlı projenin ayrıntısını açar.

### Ekranın göstereceği durumlar

- Veriler alınırken yükleniyor bilgisi gösterilir.
- Teslim bulunmuyorsa henüz teslim yapılmadığı açıklanır.
- Yorum listesi boşsa henüz yorum bulunmadığı gösterilir.
- Yetkisiz erişim için erişim hatası gösterilir.
- Görev bulunamazsa açıklayıcı mesaj gösterilir.

### Planlanan API işlemleri

- GET /tasks/{task_id}
  Görevin ayrıntılarını getirir.

- GET /tasks/{task_id}/submissions
  Göreve ait teslim sürümlerini getirir.

- POST /tasks/{task_id}/comments
  Göreve yeni yorum ekler.

### İlgili kullanım senaryoları

- KS-01 Proje oluşturma ve görev atama
- KS-02 Teslim gönderme, revizyon ve onay
- KS-03 Toplantı kararından görev oluşturma
























## Ekran 5 Teslim İnceleme

### Kullanıcı

Akademisyen

### Amaç

Bir teslim sürümünü incelemek, değerlendirme
yorumu yazmak ve onay, revizyon veya ret kararı vermektir.

### Ekrana ulaşma

Görev ayrıntısındaki teslim geçmişinden ilgili
sürümün İncele düğmesine tıklanır.

### Yerleşim taslağı

```text
+--------------+-----------------------------------------------------+
| AcadFlow     | Teslim İnceleme                                     |
|              |                                                     |
| Panel        | Proje [Literatür Projesi]                            |
| Projeler     | Görev [Kaynak taraması]                              |
| Görevler     |                                                     |
| Teslimler    | Gönderen [Araştırmacı 1]                             |
| Toplantılar  | Teslim tarihi [...]                                 |
| Dosyalar     | Sürüm [v2 ▼]                                        |
| Duyurular    | Durum [İnceleme bekliyor]                            |
| Raporlar     |                                                     |
|              | Teslim içeriği                                      |
|              | Dosya, bağlantı veya metin burada gösterilir.        |
|              |                                                     |
|              | Değerlendirme yorumu                                |
|              | [.................................................] |
|              | [.................................................] |
|              |                                                     |
|              | [Onayla]       [Revizyon İste]       [Reddet]        |
|              |                                                     |
|              | Değerlendirme geçmişi                               |
|              | v1 için verilen karar ve yorum burada gösterilir.   |
|              |                                                     |
|              | [Göreve Dön]                                        |
+--------------+-----------------------------------------------------+
```

Gösterilen proje, görev, araştırmacı ve
sürüm bilgileri örnek verilerdir.

### Ekrandaki bilgiler

- Teslimin bağlı olduğu proje ve görev
- Teslimi gönderen kullanıcı
- Gönderim tarihi ve sürüm numarası
- Teslim edilen dosya, bağlantı veya metin
- Seçilen sürüme ait değerlendirmeler
- Önceki sürümler ve karar geçmişi

### Ekrandaki işlemler

1. Seçilen teslim sürümü sunucudan alınır.
2. Akademisyen teslim içeriğini inceler.
3. Sürüm seçimi üzerinden önceki teslimleri görüntüleyebilir.
4. Akademisyen değerlendirme yorumunu yazar.
5. Onayla, Revizyon İste veya Reddet işlemini seçer.
6. Sunucu kullanıcının inceleme yetkisini ve
   kararın geçerliliğini kontrol eder.
7. Karar ve yorum ilgili teslim sürümüne kaydedilir.
8. Onay kararında görev Onaylandı durumuna geçirilir.
9. Revizyon kararında görev Revizyon İstendi
   durumuna geçirilir.
10. Ret kararı teslimin değerlendirme geçmişine eklenir.
11. Göreve Dön düğmesi görev ayrıntısını açar.

### Ekranın göstereceği durumlar

- Teslim alınırken yükleniyor bilgisi gösterilir.
- Karar kaydedilirken işlem sürüyor bilgisi gösterilir.
- Başarılı işlemde kararın kaydedildiği açıklanır.
- Yetkisiz işlem için erişim hatası gösterilir.
- Teslim bulunamazsa açıklayıcı mesaj gösterilir.
- Dosya açılamazsa dosyaya erişim hatası gösterilir.

### Planlanan API işlemleri

- GET /submissions/{submission_id}
  Seçilen teslim sürümünün bilgilerini getirir.

- POST /submissions/{submission_id}/reviews
  Teslim için değerlendirme kararı ve yorum kaydeder.

### İlgili kullanım senaryosu

KS-02 Teslim gönderme, revizyon ve onay