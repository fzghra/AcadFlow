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

export type RegistrationInput = { full_name: string; email: string; password: string }

export class RegistrationOutcomeUnknownError extends Error {
  constructor() {
    super('Kayıt sonucu doğrulanamadı. Aynı bilgileri tekrar göndermeden önce giriş yapmayı dene.')
    this.name = 'RegistrationOutcomeUnknownError'
  }
}

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '')

// Account creation uses the existing public endpoint and the server's default role.
// A lost response may hide a committed account; the UI must not automatically retry.
export async function registerAccount(input: RegistrationInput, signal?: AbortSignal): Promise<User> {
  const fullName = input.full_name.trim(), email = input.email.trim().toLowerCase()
  if (!fullName || !email || !input.password.trim()) throw new Error('Ad soyad, e-posta ve parolanı gir.')
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/api/accounts/register`, {
      method: 'POST', redirect: 'error',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: fullName, email, password: input.password }), signal,
    })
  } catch { throw new RegistrationOutcomeUnknownError() }
  let data: unknown
  try { data = await response.json() } catch {
    if (response.ok || response.status >= 500) throw new RegistrationOutcomeUnknownError()
    throw new Error('Kayıt tamamlanamadı. Bilgilerini kontrol et.')
  }
  if (!response.ok) {
    if (response.status >= 500) throw new RegistrationOutcomeUnknownError()
    const detail = typeof data === 'object' && data !== null && 'detail' in data ? data.detail : undefined
    throw new Error(typeof detail === 'string' ? detail : 'Kayıt tamamlanamadı. Bilgilerini kontrol et.')
  }
  if (typeof data !== 'object' || data === null || !('id' in data) || typeof data.id !== 'number'
    || !Number.isSafeInteger(data.id) || data.id < 1 || !('full_name' in data) || data.full_name !== fullName
    || !('email' in data) || data.email !== email || !('created_at' in data) || typeof data.created_at !== 'string'
    || !Number.isFinite(Date.parse(data.created_at))) throw new RegistrationOutcomeUnknownError()
  return data as User
}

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
