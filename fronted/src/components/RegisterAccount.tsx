import { useEffect, useRef, useState } from 'react'
import { registerAccount, RegistrationOutcomeUnknownError } from '../services/authService'

type Props = { onBack: (email: string) => void; onRegistered: (email: string) => void }

export default function RegisterAccount({ onBack, onRegistered }: Props) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const mounted = useRef(false), pending = useRef(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; controller.current?.abort(); pending.current = false }
  }, [])

  function edited() { setError('') }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || uncertain) return
    if (!fullName.trim() || !email.trim() || !password.trim()) {
      setError('Ad soyad, e-posta ve parolanı gir.'); return
    }
    if (password !== confirmation) { setError('Parolalar eşleşmiyor.'); return }
    pending.current = true; setSaving(true); setError('')
    const current = new AbortController(); controller.current = current
    try {
      const user = await registerAccount({ full_name: fullName, email, password }, current.signal)
      if (!mounted.current || current.signal.aborted) return
      setPassword(''); setConfirmation('')
      onRegistered(user.email)
    } catch (cause) {
      if (!mounted.current || current.signal.aborted) return
      setError(cause instanceof Error ? cause.message : 'Kayıt tamamlanamadı.')
      if (cause instanceof RegistrationOutcomeUnknownError) { setUncertain(true); setPassword(''); setConfirmation('') }
    } finally {
      pending.current = false
      if (mounted.current) setSaving(false)
    }
  }

  return <main className="auth-page">
    <section className="auth-card" aria-labelledby="register-title">
      <p className="brand">AcadFlow</p>
      <h1 id="register-title">Hesap Oluştur</h1>
      <p>Hesabını oluştur, projelerine katıl ve çalışmalarını takip et.</p>
      <form onSubmit={event => { void submit(event) }}>
        <label htmlFor="register-name">Ad soyad</label>
        <input id="register-name" name="full_name" autoComplete="name" required value={fullName} disabled={saving || uncertain}
          onChange={event => { setFullName(event.target.value); edited() }} />
        <label htmlFor="register-email">E-posta</label>
        <input id="register-email" name="email" type="email" autoComplete="email" required value={email} disabled={saving || uncertain}
          onChange={event => { setEmail(event.target.value); edited() }} />
        <label htmlFor="register-password">Parola</label>
        <input id="register-password" name="password" type="password" autoComplete="new-password" required value={password} disabled={saving || uncertain}
          onChange={event => { setPassword(event.target.value); edited() }} />
        <label htmlFor="register-confirmation">Parolayı tekrar yaz</label>
        <input id="register-confirmation" name="password_confirmation" type="password" autoComplete="new-password" required value={confirmation} disabled={saving || uncertain}
          onChange={event => { setConfirmation(event.target.value); edited() }} />
        <button type="submit" disabled={saving || uncertain}>{saving ? 'Hesap oluşturuluyor…' : 'Hesabı Oluştur'}</button>
        <button type="button" disabled={saving} onClick={() => onBack(email.trim().toLowerCase())}>Girişe Dön</button>
      </form>
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {uncertain && <p className="form-message" role="status">Kaydın oluşmuş olabilir. Girişe Dön düğmesiyle hesabını kontrol et.</p>}
    </section>
  </main>
}
