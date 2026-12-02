import { useState } from 'react'
import './App.css'
import { login, updateProfile, type User } from './services/authService'
import ForgotPassword from './components/ForgotPassword'
import RegisterAccount from './components/RegisterAccount'
import Projects from './components/Projects'

function formatMembershipDate(value: string): string {
  const isoDate = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`

  return new Date(isoDate).toLocaleDateString('tr-TR', {
    timeZone: 'Europe/Istanbul',
  })
}

function App() {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // O anda giriş yapmış olan kullanıcıyı tutar.
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [showPasswordReset, setShowPasswordReset] = useState(false)
  const [showRegistration, setShowRegistration] = useState(false)
  const [loginEmail, setLoginEmail] = useState('')
  const [currentPage, setCurrentPage] = useState<'projects' | 'profile'>('projects')

  // Hesaptan çıkarken ekran ve mesaj bilgilerini de temizler.
  function logout() {
    setCurrentUser(null)
    setShowRegistration(false)
    setLoginEmail('')
    setCurrentPage('projects')
    setShowPasswordReset(false)
    setMessage('')
    setError('')
  }

  function openProfile() {
    setCurrentPage('profile')
    setMessage('')
    setError('')
  }

  function openProjects() {
    setCurrentPage('projects')
    setMessage('')
    setError('')
  }

  // Giriş yapan kullanıcıya seçili ekranı gösterir.
  if (currentUser) {
    if (currentPage === 'projects') {
      return (
        <Projects
        key={currentUser.id}
        userId={currentUser.id}
        fullName={currentUser.full_name}
        onOpenProfile={openProfile}
        onLogout={logout}
        />
      )
    }

    return (
      <main className="auth-page">
        <section className="auth-card" aria-labelledby="profile-title">
          <p className="brand">AcadFlow</p>
          <h1 id="profile-title">Profilim</h1>

          <form
            onSubmit={async (event) => {
              event.preventDefault()

              const formData = new FormData(event.currentTarget)
              const fullName = String(formData.get('full_name') ?? '')

              setMessage('')
              setError('')
              setIsSubmitting(true)

              try {
                const updatedUser = await updateProfile(currentUser.id, fullName)
                setCurrentUser(updatedUser)
                setMessage('Profilin güncellendi.')
              } catch (err) {
                setError(
                  err instanceof Error
                    ? err.message
                    : 'Profil güncellenirken bir sorun oluştu.',
                )
              } finally {
                setIsSubmitting(false)
              }
            }}
          >
            <label htmlFor="full-name">Ad soyad</label>
            <input
              id="full-name"
              name="full_name"
              type="text"
              autoComplete="name"
              defaultValue={currentUser.full_name}
              disabled={isSubmitting}
              required
            />

            <p>
              <strong>E-posta:</strong> {currentUser.email}
            </p>

            <p>
              <strong>Üyelik tarihi:</strong>{' '}
              {formatMembershipDate(currentUser.created_at)}
            </p>

            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Kaydediliyor…' : 'Değişiklikleri Kaydet'}
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={openProjects}
            >
              Projelerime Dön
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={logout}
            >
              Çıkış Yap
            </button>
          </form>

          {error && (
            <p className="form-message form-error" role="alert">
              {error}
            </p>
          )}

          {message && (
            <p className="form-message" role="status">
              {message}
            </p>
          )}
        </section>
      </main>
    )
  }

  if (showRegistration) {
    return <RegisterAccount onBack={email => {
      setLoginEmail(email); setShowRegistration(false); setError(''); setMessage('')
    }} onRegistered={email => {
      setLoginEmail(email); setShowRegistration(false); setError('')
      setMessage('Hesabın oluşturuldu. E-posta ve parolanla giriş yapabilirsin.')
    }} />
  }

  if (showPasswordReset) {
    return (
      <ForgotPassword
        onBack={() => setShowPasswordReset(false)}
      />
    )
  }

  // Kullanıcı yoksa giriş formunu gösterir.
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <p className="brand">AcadFlow</p>
        <h1 id="login-title">Hesabına giriş yap</h1>
        <p>Proje ve görevlerini tek yerden takip et.</p>

        <form
          onSubmit={async (event) => {
            event.preventDefault()

            // Form alanlarındaki değerleri alır.
            const formData = new FormData(event.currentTarget)
            const email = String(formData.get('email') ?? '')
            const password = String(formData.get('password') ?? '')

            setMessage('')
            setError('')
            setIsSubmitting(true)

            try {
              const user = await login(email, password)

              // Kullanıcıyı saklar ve Projelerim ekranını açar.
              setCurrentUser(user)
              setCurrentPage('projects')
              setMessage(`Hoş geldin, ${user.full_name}.`)
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : 'Giriş sırasında bir sorun oluştu.',
              )
            } finally {
              setIsSubmitting(false)
            }
          }}
        >
          <label htmlFor="email">E-posta</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            defaultValue={loginEmail}
            placeholder="E-posta adresin"
            required
          />

          <label htmlFor="password">Parola</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Parolan"
            required
          />

          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Giriş yapılıyor…' : 'Giriş Yap'}
          </button>

          <button type="button" disabled={isSubmitting} onClick={() => {
            setMessage(''); setError(''); setShowRegistration(true)
          }}>Hesap Oluştur</button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              setMessage('')
              setError('')
              setShowPasswordReset(true)
            }}
          >
            Parolamı Unuttum
          </button>
        </form>

        {error && (
          <p className="form-message form-error" role="alert">
            {error}
          </p>
        )}

        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}
      </section>
    </main>
  )
}

export default App