# Faz 8 doğrulama

- 13 yalıtılmış SQLite testi: doğru toplamlar, en son sürüm, alt görevler, proje filtresi, görüntüleyici erişimi, yetkisiz proje, boş hesap/proje, Türkiye'de gün değişimi, eski durumlar, yinelenen üyelik, salt okuma ve sabit sorgu sayısı.
- 16 arayüz/servis testi: yanıt doğrulaması, filtre kapsamı, tutarsız sayaç reddi, CSV ve formül koruması, yavaş eski istek, hesap değişimi, iptal ve hatada eski sayaçları gizleme.
- Gerçek FastAPI uygulaması + özel SQLite verisiyle Chrome'da 1280 ve 390 piksel: sayaçlar, filtre, CSV dosyası, mevcut proje ekranına geçiş, hata/boş durumlar ve erişim kontrolleri. Tarayıcı Amerika/New_York saatindeyken Türkiye saati doğrulandı.
- Mevcut PostgreSQL'de üç hesabın rapor sayıları bağımsız hesaplamayla karşılaştırıldı. İşlem `SET TRANSACTION READ ONLY` altında yürütüldü; gerçek veriler değiştirilmedi.
- 8 kurulum testi: ayrı dal açma, main kaydını koruma, önceki kaynak/yeni dosya çakışması, kaydedilmemiş iş, yanlış dal, geri alma ve PATH dışında Visual Studio Git bulma. Paket kurulmuş kopyada backend testleri ve strict TypeScript tekrar doğrulandı.
- Mevcut API yollarının ve şemalarının değişmediği karşılaştırıldı. Strict TypeScript kontrolü geçti.

Windows doğrulaması (02.12.2026): kurulum, backend testleri ve web derlemesi geçti. Canlı panel sayaçları PostgreSQL kayıtlarıyla eşleşti. Deneme2 filtresi ve indirilen CSV içeriği doğrulandı.

Backend testleri: `python -m unittest test_reports_phase8 -v` (backend klasöründe). Testler kendi geçici SQLite tablolarını oluşturur, gerçek veri tabanına sorgu göndermez.
