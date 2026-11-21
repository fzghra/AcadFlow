import { useState } from 'react'
import { resetPassword } from '../services/authService'

type ResetPasswordProps = {
  email: string
  onBack: () => void
  onRequestAgain: () => void
}

function ResetPassword({
  email,
  onBack,
  onRequestAgain,
}: ResetPasswordProps) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [completed, setCompleted] = useState(false)

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="new-password-title">
        <p className="brand">AcadFlow</p>
        <h1 id="new-password-title">Yeni parola belirle</h1>
        <p>{email}</p>
        <p className="demo-note">
        Aldığın 6 haneli sıfırlama kodunu gir. Kod 15 dakika geçerlidir
        ve tek kullanımlıktır.
        </p>

        {!completed && (
          <form
            onSubmit={async (event) => {
              event.preventDefault()

              const formData = new FormData(event.currentTarget)
              const code = String(formData.get('reset_code') ?? '')
              const password = String(formData.get('new_password') ?? '')
              const repeat = String(formData.get('password_repeat') ?? '')

              setMessage('')
              setError('')

              if (password !== repeat) {
                setError('Parolalar eşleşmiyor.')
                return
              }

              setIsSubmitting(true)

              try {
                const result = await resetPassword(email, code, password)
                setMessage(result)
                setCompleted(true)
              } catch (err) {
                setError(
                  err instanceof Error
                    ? err.message
                    : 'Parola güncellenirken bir sorun oluştu.',
                )
              } finally {
                setIsSubmitting(false)
              }
            }}
          >
            <label htmlFor="reset-code">Sıfırlama kodu</label>
            <input
              id="reset-code"
              name="reset_code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
            />

            <label htmlFor="new-password">Yeni parola</label>
            <input
              id="new-password"
              name="new_password"
              type="password"
              autoComplete="new-password"
              required
            />

            <label htmlFor="password-repeat">Yeni parola tekrarı</label>
            <input
              id="password-repeat"
              name="password_repeat"
              type="password"
              autoComplete="new-password"
              required
            />

            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Güncelleniyor…' : 'Parolayı Güncelle'}
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onRequestAgain}
            >
              Yeni Sıfırlama İsteği Oluştur
            </button>
          </form>
        )}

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

        <button
          type="button"
          disabled={isSubmitting}
          onClick={onBack}
        >
          Giriş Ekranına Dön
        </button>
      </section>
    </main>
  )
}

export default ResetPassword