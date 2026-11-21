import { useState } from 'react'
import { requestPasswordReset } from '../services/authService'
import ResetPassword from './ResetPassword'

// Bu ekranın dışarıdan aldığı bilgiler
type ForgotPasswordProps = {
  onBack: () => void
}

function ForgotPassword({ onBack }: ForgotPasswordProps) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)

  
  if (showNewPassword) {
  return (
    <ResetPassword
      email={resetEmail}
      onBack={onBack}
      onRequestAgain={() => {
        setShowNewPassword(false)
        setResetEmail('')
        setMessage('')
        setError('')
      }}
    />
  )
}
  
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="reset-title">
        <p className="brand">AcadFlow</p>
        <h1 id="reset-title">Parolanı sıfırla</h1>
        <p>Hesabınla ilişkili e-posta adresini gir.</p>

        <form
          onSubmit={async (event) => {
            event.preventDefault()

            const formData = new FormData(event.currentTarget)
            const email = String(formData.get('email') ?? '')

            setMessage('')
            setError('')
            setIsSubmitting(true)

            try {
              const result = await requestPasswordReset(email)
              setResetEmail(email.trim().toLowerCase())
              setMessage(result)
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : 'İstek sırasında bir sorun oluştu.',
              )
            } finally {
              setIsSubmitting(false)
            }
          }}
        >
          <label htmlFor="reset-email">E-posta</label>
          <input
          id="reset-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="E-posta adresin"
          disabled={isSubmitting}
          onChange={() => {
              setMessage('')
              setError('')
              setResetEmail('')
          }}
          required
          />

          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Gönderiliyor…' : 'Sıfırlama İsteği Gönder'}
          </button>
          
          
          {message && (
              <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setShowNewPassword(true)}
              >
              Yeni Parola Belirle             
              </button>
          )}
          <button
          type="button"
          disabled={isSubmitting}
          onClick={onBack}

  
          >
            
          Giriş Ekranına Dön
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

export default ForgotPassword