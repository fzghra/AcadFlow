export type User = {
  id: number
  full_name: string
  email: string
  created_at: string
}

type MessageResponse = {
  message: string
  delivery?: string
}

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '')

// API'ye JSON gönderir ve hata mesajlarını işler.
async function apiRequest<T>(
  path: string,
  method: 'POST' | 'PUT',
  body: object,
): Promise<T> {
  let response: Response

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error(
      'Sunucuya ulaşılamadı. Backend’in çalıştığını kontrol et.',
    )
  }

  const data: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const detail =
      typeof data === 'object' && data !== null && 'detail' in data
        ? data.detail
        : undefined

    throw new Error(
      typeof detail === 'string'
        ? detail
        : response.status === 422
          ? 'Gönderilen bilgiler geçersiz. Alanları kontrol et.'
          : `İstek tamamlanamadı (${response.status}).`,
    )
  }

  if (typeof data !== 'object' || data === null) {
    throw new Error('Sunucudan geçerli bir yanıt alınamadı.')
  }

  return data as T
}

// Gerçek hesap bilgileriyle giriş yapar.
export async function login(
  email: string,
  password: string,
): Promise<User> {
  const normalizedEmail = email.trim().toLowerCase()

  if (!normalizedEmail || !password) {
    throw new Error('E-posta ve parolanı gir.')
  }

  return apiRequest<User>('/api/accounts/login', 'POST', {
    email: normalizedEmail,
    password,
  })
}

// Giriş yapan kullanıcının adını günceller.
export async function updateProfile(
  userId: number,
  fullName: string,
): Promise<User> {
  const cleanName = fullName.trim()

  if (!Number.isInteger(userId) || userId <= 0) {
    throw new Error('Kullanıcı bilgisi bulunamadı. Tekrar giriş yap.')
  }

  if (!cleanName) {
    throw new Error('Ad soyad boş bırakılamaz.')
  }

  return apiRequest<User>(`/api/accounts/${userId}`, 'PUT', {
    full_name: cleanName,
  })
}

// Sunucudan parola sıfırlama kodu ister.
export async function requestPasswordReset(
  email: string,
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase()

  if (!normalizedEmail) {
    throw new Error('E-posta adresini gir.')
  }

  const result = await apiRequest<MessageResponse>(
    '/api/accounts/forgot-password',
    'POST',
    { email: normalizedEmail },
  )

  if (result.delivery === 'console_dev') {
    return 'Test modu: E-posta gönderilmedi. Sıfırlama kodunu backend terminalinden alabilirsin.'
  }

  return result.message
}

// Sunucunun ürettiği kodla yeni parolayı kaydeder.
export async function resetPassword(
  email: string,
  resetCode: string,
  newPassword: string,
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase()
  const cleanCode = resetCode.trim()

  if (!normalizedEmail) {
    throw new Error('E-posta adresini gir.')
  }

  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Sıfırlama kodu 6 rakamdan oluşmalıdır.')
  }

  if (!newPassword.trim()) {
    throw new Error('Yeni parola boş bırakılamaz.')
  }

  const result = await apiRequest<MessageResponse>(
    '/api/accounts/reset-password',
    'POST',
    {
      email: normalizedEmail,
      reset_code: cleanCode,
      new_password: newPassword,
    },
  )

  return result.message
}