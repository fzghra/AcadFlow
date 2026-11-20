// Uygulamada kullanacağımız kullanıcı bilgilerinin tipi
export type User = {
  id: number
  full_name: string
  email: string
}

// Yalnızca demo için kullanılan örnek kullanıcı
const demoUser: User = {
  id: 1,
  full_name: 'Demo Kullanıcı',
  email: 'deneme@example.com',
}

// Demo parolası
let demoPassword = 'Deneme123!'

// Son sıfırlama isteği
let resetRequest: {
  email: string
  expiresAt: number
} | null = null


// E-posta ve parolayı kontrol eden giriş fonksiyonu
export async function login(
  email: string,
  password: string,
): Promise<User> {
  // Sunucudan cevap bekliyormuş gibi yarım saniye bekler
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 500)
  })

  const normalizedEmail = email.trim().toLowerCase()

  if (
    normalizedEmail !== demoUser.email ||
    password !== demoPassword  ) {
    throw new Error('E-posta veya parola hatalı.')
  }

  return { ...demoUser }
}




// Demo kullanıcının ad soyadını günceller
export async function updateProfile(fullName: string): Promise<User> {
  const cleanName = fullName.trim()

  if (!cleanName) {
    throw new Error('Ad soyad boş bırakılamaz.')
  }

  await new Promise<void>((resolve) => {
    setTimeout(resolve, 500)
  })

  demoUser.full_name = cleanName

  return { ...demoUser }
}











// Demo parola sıfırlama isteği
export async function requestPasswordReset(
  email: string,
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase()

  if (!normalizedEmail) {
    throw new Error('E-posta adresini gir.')
  }

  await new Promise<void>((resolve) => {
    setTimeout(resolve, 500)
  })

  if (normalizedEmail === demoUser.email) {
    resetRequest = {
      email: normalizedEmail,
      expiresAt: Date.now() + 10 * 60 * 1000,
    }
  }

  return 'Bu adresle kayıtlı bir hesap varsa parola sıfırlama bilgileri gönderilecektir.'
}






export async function resetPassword(
  email: string,
  resetCode: string,
  newPassword: string,
): Promise<string> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 500)
  })

  const normalizedEmail = email.trim().toLowerCase()

  if (
    !resetRequest ||
    resetRequest.email !== normalizedEmail ||
    Date.now() >= resetRequest.expiresAt ||
    resetCode.trim() !== '123456'
  ) {
    throw new Error('Sıfırlama kodu geçersiz veya süresi dolmuş.')
  }

  if (!newPassword.trim()) {
    throw new Error('Yeni parola boş bırakılamaz.')
  }

  demoPassword = newPassword
  resetRequest = null

  return 'Parolan güncellendi. Yeni parolanla giriş yapabilirsin.'
}