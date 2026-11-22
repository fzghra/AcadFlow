 # AcadFlow API Sözleşmesi ve Yetkilendirme Tasarımı

## API-01 — Kimlik Doğrulama, Proje Yönetimi ve Üyelik

### Amaç ve genel kurallar

Bu belge, frontend ile backend arasındaki JSON sözleşmelerini ve uç nokta bazında rol tabanlı erişim kontrolünü (RBAC) tanımlar.

- Tüm istek ve yanıt gövdeleri `application/json` biçimindedir; gövdesiz yanıtlar bu kuralın dışındadır.
- Kimlik doğrulaması gerektiren istekler `Authorization: Bearer <token>` başlığı taşır.
- Tarih-saat değerleri ISO 8601 ve UTC biçiminde (`2025-01-31T12:00:00Z`) verilir.
- Sunucu, istemciden gelen kullanıcı kimliğini yetki kanıtı kabul etmez; kullanıcı kimliğini doğrulanmış oturumdan belirler.

### Aktörler ve yetki sınırları

| Aktör | Yetkiler |
|---|---|
| Kayıtsız kullanıcı | Kayıt ve parola sıfırlama uç noktaları |
| Kimliği doğrulanmış kullanıcı | Kendi profilini görüntüleme/güncelleme, proje oluşturma, kendisine gelen davetleri yanıtlamа |
| Proje yöneticisi / yürütücüsü | Yalnızca yönettiği projelerin ayrıntılarını yönetme, araştırmacı davet etme ve görev atama |
| Proje üyesi | Üyesi olduğu projelerin izin verilen ayrıntılarını görüntüleme |

Her proje isteğinde üyelik/rol kontrolü sunucu tarafında yapılır. Listeleme yanıtları yalnızca kullanıcının üyesi veya yöneticisi olduğu projeleri içerir. Kaynak kimliklerini tahmin etmek erişim sağlamaz.

### JSON sözleşmeleri

Başarılı yanıtlar ilgili kaynağı doğrudan JSON olarak döndürür. Örnek proje yanıtı:

```json
{
	"id": "prj_123",
	"name": "Araştırma projesi",
	"description": "Proje açıklaması",
	"created_by": "usr_456",
	"members": [
		{ "user_id": "usr_456", "role": "manager" }
	],
	"created_at": "2025-01-31T12:00:00Z"
}
```

Hata yanıtları tutarlı biçimde aşağıdaki yapıyı kullanır:

```json
{
	"error": {
		"code": "VALIDATION_ERROR",
		"message": "İstek doğrulanamadı.",
		"details": []
	}
}
```

`details` alanı isteğe bağlıdır. Parola, sıfırlama kodu ve erişim belirteci hiçbir yanıtta döndürülmez.

## Uç noktalar

### Kullanıcı ve kimlik yönetimi

#### `POST /api/users/register` — Kayıt

Kimlik doğrulaması gerekmez. E-posta adresi benzersiz olmalıdır.

İstek:

```json
{
	"name": "Ada Yılmaz",
	"email": "ada@example.edu",
	"password": "Kullanıcının belirlediği parola"
}
```

Başarı: `201 Created`

```json
{
	"id": "usr_456",
	"name": "Ada Yılmaz",
	"email": "ada@example.edu"
}
```

E-posta zaten kayıtlıysa `409 Conflict` döndürülür.

#### `GET /api/users/{user_id}` — Profil görüntüleme

Kimlik doğrulaması gerekir. Kullanıcı yalnızca kendi profilini görüntüleyebilir; başka bir kullanıcıya ait profil isteği `403 Forbidden` ile reddedilir.

Başarı: `200 OK`; yanıt temel profil alanlarını içerir (`id`, `name`, `email`). Parola bilgisi içermez.

#### `PATCH /api/users/{user_id}` — Profil güncelleme

Kimlik doğrulaması gerekir ve yalnızca oturum sahibi kendi profilini güncelleyebilir. İstek, güncellenecek alanları içerir; başarı `200 OK` ile güncel profili döndürür.

#### `POST /api/auth/forgot-password` — Sıfırlama kodu talebi

Kimlik doğrulaması gerekmez. İstek:

```json
{ "email": "ada@example.edu" }
```

Yanıt `200 OK` olur ve e-posta adresinin kayıtlı olup olmadığını açıklamaz. Kayıtlı adres için e-posta üzerinden tek kullanımlık, süreli kod gönderilir.

#### `POST /api/auth/reset-password` — Parola sıfırlama

Kimlik doğrulaması gerekmez. İstek:

```json
{
	"email": "ada@example.edu",
	"code": "e-posta ile gönderilen kod",
	"new_password": "Yeni parola"
}
```

Sunucu kodun süresini ve SHA-256 özetini doğrular; başarılı doğrulamada kodu geçersiz kılar ve parolayı günceller. Başarı `200 OK`, geçersiz veya süresi dolmuş kod `400 Bad Request` döndürür.

### Proje ve üyelik yönetimi

#### `POST /api/projects` — Proje oluşturma

Kimlik doğrulaması gerekir. Proje oturum sahibi adına oluşturulur ve oluşturan kullanıcı `ProjectMembers` kaydına `manager` rolüyle eklenir.

İstek:

```json
{
	"name": "Araştırma projesi",
	"description": "Proje açıklaması"
}
```

Başarı: `201 Created` ve proje kaydı.

#### `GET /api/projects` — Projeleri listeleme

Kimlik doğrulaması gerekir. Yalnızca isteği yapan kullanıcının üyesi veya yöneticisi olduğu projeler `200 OK` yanıtında döndürülür.

#### `GET /api/projects/{project_id}` — Proje ayrıntısı

Kimlik doğrulaması gerekir. Sunucu proje üyeliğini doğrular; yetkisiz erişim `403 Forbidden`, bulunmayan proje `404 Not Found` döndürür. Başarı yanıtı proje ayrıntılarını ve üye listesini içerir.

#### `POST /api/projects/{project_id}/invitations` — Üye daveti

Kimlik doğrulaması ve ilgili projede `manager` yetkisi gerekir. Yönetici, sistemde kayıtlı araştırmacının e-posta adresiyle davet oluşturur.

İstek:

```json
{
	"email": "arastirmaci@example.edu"
}
```

Başarı: `201 Created`; yanıt davetin `id`, `project_id`, `email` ve `status` alanlarını içerir. Yönetici olmayan üye için `403 Forbidden` döndürülür.

#### `POST /api/invitations/{invitation_id}/respond` — Daveti yanıtla

Kimlik doğrulaması gerekir. Yalnızca davetin alıcısı yanıt verebilir.

İstek:

```json
{ "decision": "accept" }
```

`decision` değeri `accept` veya `decline` olmalıdır. Kabul edilen davette kullanıcı proje üyesi olarak eklenir. Başarı `200 OK` ile güncel davet durumunu döndürür.

### Hata yönetimi ve HTTP durum kodları

| Durum kodu | Kullanım |
|---|---|
| `200 OK` | Başarılı sorgu veya güncelleme |
| `201 Created` | Kaynak oluşturuldu |
| `400 Bad Request` | Bozuk JSON, geçersiz sıfırlama kodu veya biçim |
| `401 Unauthorized` | Kimlik doğrulaması eksik/geçersiz |
| `403 Forbidden` | Kimliği doğrulanmış kullanıcının işlem veya kaynak için yetkisi yok |
| `404 Not Found` | İstenen proje, kullanıcı veya davet bulunamadı |
| `409 Conflict` | Benzersizlik çakışması (ör. kayıtlı e-posta) |
| `422 Unprocessable Entity` | JSON geçerli, ancak alanlar eksik veya iş kuralına aykırı |

`403` ve `404` yanıtları, yetkisiz kullanıcılara başka kullanıcıların veya projelerin varlığını açığa çıkarmayacak şekilde uygulanmalıdır.
