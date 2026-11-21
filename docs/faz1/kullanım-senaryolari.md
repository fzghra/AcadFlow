# AcadFlow Kullanım Senaryoları

## KS-01 Proje oluşturma ve görev atama

### Amaç

Akademisyenin bir proje oluşturması, araştırmacıyı projeye
davet etmesi ve kabul eden üyeye görev atamasıdır.

### Aktörler

- Akademisyen
- Öğrenci veya araştırmacı

### Ön koşullar

- Akademisyen kendi hesabıyla sisteme giriş yapmıştır.
- Davet edilecek kişinin e-posta adresi bilinmektedir.

### İşlem adımları

1. Akademisyen Projeler ekranını açar.
2. Yeni Proje seçeneğine tıklar.
3. Projenin başlığını, türünü, açıklamasını, hedeflerini
   ve tarih bilgilerini girer.
4. Sistem bilgileri doğrular ve projeyi kaydeder.
5. Akademisyen araştırmacının e-posta adresine davet gönderir.
6. Araştırmacı daveti kabul eder ve proje üyeliği oluşur.
7. Akademisyen proje içinde yeni görev oluşturur.
8. Göreve başlık, sorumlu, öncelik, son tarih, açıklama,
   kontrol listesi ve beklenen çıktı bilgilerini ekler.
9. Sistem, seçilen sorumlunun proje üyesi olduğunu
   kontrol ederek görevi kaydeder.
10. Araştırmacı kendi hesabıyla projeyi ve görevini görüntüler.

### Hata durumları

- Geçersiz proje bilgileri için sistem açıklayıcı hata gösterir.
- Proje dışındaki bir kullanıcıya görev atama isteği reddedilir.
- Yetkisiz proje erişimi isteği reddedilir.

### Başarılı sonuç

Proje oluşturulmuştur. Araştırmacının proje üyeliği ve
kendisine atanmış görev sistemde kayıtlıdır.





## KS-02 Teslim gönderme, revizyon ve onay

### Amaç

Araştırmacının görevine teslim yapması, akademisyenin
teslimi değerlendirmesi ve gerekli düzeltmelerden sonra
görevi onaylamasıdır.

### Aktörler

- Öğrenci veya araştırmacı
- Akademisyen

### Ön koşullar

- Kullanıcılar kendi hesaplarıyla sisteme giriş yapmıştır.
- Araştırmacı ilgili projenin üyesidir.
- Görev araştırmacıya atanmıştır.

### İşlem adımları

1. Araştırmacı kendisine atanan görevi açar.
2. Dosya, bağlantı veya metin içeren ilk teslimini gönderir.
3. Sistem teslimi v1 olarak kaydeder ve görevi
   İnceleme Bekliyor durumuna geçirir.
4. Akademisyen teslimi açıp inceler.
5. Akademisyen açıklayıcı bir yorumla revizyon ister.
6. Sistem kararı kaydeder ve görevi
   Revizyon İstendi durumuna geçirir.
7. Araştırmacı yorumu okuyup düzeltmelerini yapar
   ve yeni teslim gönderir.
8. Sistem yeni teslimi v2 olarak kaydeder ve görevi
   yeniden İnceleme Bekliyor durumuna geçirir.
9. Akademisyen v2 teslimini inceler ve onaylar.
10. Sistem onay kararını kaydeder ve görevi
    Onaylandı durumuna geçirir.

### Alternatif akış

Akademisyen teslimi reddederse ret kararı ve
değerlendirme yorumu teslim geçmişine kaydedilir.

### Hata durumları

- Yetkisiz teslim görüntüleme ve gönderme istekleri reddedilir.
- İzin verilen tür veya boyut sınırına uymayan dosya için
  açıklayıcı hata gösterilir.
- Yetkisiz inceleme kararı verme isteği reddedilir.

### Başarılı sonuç
Görev onaylanır. Teslimin tüm sürümleri ve değerlendirme geçmişi korunur.





## KS-03 Toplantı kararından görev oluşturma

### Amaç

Toplantı kararlarının kaydedilmesi, seçilen kararların
göreve dönüştürülmesi ve ilerlemelerinin sonraki
toplantıda takip edilmesidir.

### Aktörler

- Akademisyen
- Öğrenci veya araştırmacı

### Ön koşullar

- Kullanıcılar kendi hesaplarıyla sisteme giriş yapmıştır.
- İlgili proje sistemde kayıtlıdır.
- Katılımcılar ilgili projenin üyeleridir.

### İşlem adımları

1. Akademisyen ilgili projenin Toplantılar ekranını açar.
2. Toplantının tarihini, saatini, gündemini ve
   katılımcılarını belirler.
3. Sistem toplantıyı kaydeder ve katılımcılara davet iletir.
4. Katılımcılar davete katılım yanıtı verir.
5. Akademisyen toplantı tutanağını ve alınan kararları kaydeder.
6. Akademisyen bir kararı seçip Göreve Dönüştür
   işlemini başlatır.
7. Görevin sorumlusunu, son tarihini ve beklenen
   çıktısını belirler.
8. Sistem sorumlunun proje üyeliğini kontrol eder.
   Görevi oluşturup ilgili toplantı kararına bağlar.
9. Araştırmacı görevi görüntüler ve ilerlemesini günceller.
10. Sonraki toplantıda kararın bağlantılı görevi açılarak
    güncel durumu değerlendirilir.

### Alternatif akış

Katılımcı daveti reddederse katılım yanıtı
toplantı kaydında gösterilir.

### Hata durumları

- Eksik veya geçersiz toplantı bilgileri için hata gösterilir.
- Proje dışındaki kullanıcıya görev atama isteği reddedilir.
- Yetkisiz toplantı görüntüleme ve düzenleme
  istekleri reddedilir.

### Başarılı sonuç

Toplantı, katılım yanıtları, tutanak ve kararlar kaydedilmiştir.
Oluşturulan görev ilgili kararla ilişkilendirilmiştir.
Görevin ilerlemesi sonraki toplantıda görüntülenebilir.

Görev onaylanmıştır. v1 ve v2 teslimleri ile
ilgili yorumlar ve inceleme kararları geçmişte saklanır.








## KS-04 Geciken görevleri izleme ve ekibe duyuru gönderme

### Amaç

Akademisyenin geciken görevleri görüntülemesi,
ilgili proje üyelerine duyuru veya toplu e-posta
göndermesi ve gönderim sonuçlarını takip etmesidir.

### Aktörler

- Akademisyen
- Öğrenci veya araştırmacı

### Ön koşullar

- Akademisyen kendi hesabıyla sisteme giriş yapmıştır.
- İlgili proje ve proje üyelikleri kayıtlıdır.
- Projede son tarihi geçmiş açık bir görev bulunmaktadır.

### İşlem adımları

1. Akademisyen gösterge panelini açar.
2. Sistem, gerçek görev kayıtlarından gecikmiş
   açık görevleri hesaplayıp panelde gösterir.
3. Akademisyen ilgili projeyi ve geciken görevleri inceler.
4. Görevlerin sorumlularını, son tarihlerini ve
   güncel durumlarını görüntüler.
5. Akademisyen duyuru veya toplu e-posta oluşturur.
6. Alıcı olarak proje üyelerini veya seçtiği
   proje üyelerini belirler.
7. Sistem alıcıları ve gönderme yetkisini kontrol eder.
8. Sistem duyuruyu kaydeder veya e-posta gönderimini başlatır.
9. Gönderim sonucu her alıcı için ayrı kaydedilir.
10. Akademisyen gönderim geçmişini ve alıcı
    bazındaki durumları görüntüler.

### Alternatif akış

Bir alıcıya e-posta gönderimi başarısız olursa
ilgili alıcının durumu başarısız olarak kaydedilir.
Diğer alıcıların gönderim sonuçları ayrı tutulur.

### Hata durumları

- Eksik duyuru veya e-posta bilgileri için hata gösterilir.
- Yetkisiz gönderim isteği reddedilir.
- Geçersiz alıcı seçimi için hata gösterilir.

### Başarılı sonuç

Geciken görevler görüntülenmiştir.
Duyuru veya toplu e-posta işlemi kaydedilmiştir.
Her alıcının gönderim sonucu takip edilebilir.