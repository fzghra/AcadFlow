# Faz 8: Panel ve raporlar

Kapsam, mevcut beş çekirdek modülün kayıtlarıdır: hesaplar, projeler/üyelikler, görevler, teslim/inceleme ve toplantılar. Duyuru veya bildirim modülü eklenmez.

Projelerim ekranındaki **Panel ve Raporlar** düğmesi özet paneli açar. Proje filtresi sayaçları, proje tablosunu, geciken görev listesini, etkinlikleri ve indirilen CSV dosyasını birlikte daraltır. Mevcut proje ekranına panelden ulaşılır.

## Sayaçların anlamı

- Görev sayıları ana ve alt görevleri içerir. Yalnız `approved` tamamlanmış sayılır; diğer durumlar açık sayılır. Eski/tanınmayan durumlar ayrı gösterilir.
- Geciken görev: `due_date` Türkiye'deki bugünden önce ve durum `approved` değil. Bugün bitenler ve tarihi olmayanlar gecikmiş sayılmaz.
- İnceleme bekleyen teslim: görevin durumu `in_review` ve en yüksek sürüm numaralı teslimin durumu `submitted` veya `in_review`. Eski sürümler bu sayacı artırmaz. Eski veride aynı sürüm iki kez varsa en yüksek kimlikli satır seçilir.
- Toplam teslim sürümü bütün geçmişi; son sürüm onay/revizyon sayaçları görev başına yalnızca son teslimi içerir. Son sürüm onayı, görev sonradan tekrar açıldığında da sürüm geçmişindeki onayı ifade eder.
- Tamamlanma yüzdesi, onaylanan görev / toplam görev. Genel yüzde proje yüzdelerinin ortalaması değildir. Görevsiz proje %0 gösterilir.
- Yaklaşan toplantı, UTC olarak saklanan toplantı saatinin rapor anına eşit veya daha ileri olmasıdır.
- Son etkinlikler, saklanmış görev oluşturma, teslim, inceleme ve toplantı oluşturma kayıtlarının en yeni 10 tanesidir. Türetilmiş durum değişikliği geçmişi üretilmez. Gecikenler listesi son tarihi en eski 10 görevle sınırlıdır; toplam sayaç tüm gecikenleri sayar.

## Erişim ve hata davranışı

Her sorgu güncel proje üyeliğiyle sınırlanır. Üyesi olunmayan proje filtresi 403 verir. Üyeliği olmayan hesap doğrulanmış sıfır sayaç alır. API hatasında sayaçlar gizlenir; hata sıfır kayıt gibi sunulmaz. Ekrandan ayrılırken veya proje değişirken önceki istek iptal edilir. CSV yalnızca ekranda doğrulanmış filtreli özeti içerir; formül gibi başlayabilecek metinler etkisizleştirilir.

Yeni tablo, şema değişikliği veya paket bağımlılığı gerekmiyor. API yalnız okuma yapar. Mevcut `X-User-Id` sözleşmesi kullanılır. Gecikme tarihi mevcut uygulamanın Türkiye UTC+03:00 saat kuralına göre hesaplanır.
