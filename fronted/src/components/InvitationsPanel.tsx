import { useEffect, useRef, useState } from 'react'
import { listMyInvitations, respondToInvitation } from '../services/projectService'
import type { Invitation } from '../types/project'

type Props = {
  userId: number
  onBack: () => void
  onBusyChange: (value: boolean) => void
  onMembershipChanged: () => void
  onOpenProject: (projectId: number) => void
}

type InvitationState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; invitations: Invitation[] }

function InvitationsPanel({ userId, onBack, onBusyChange, onMembershipChanged, onOpenProject }: Props) {
  const [state, setState] = useState<InvitationState>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [acceptedProjectId, setAcceptedProjectId] = useState<number | null>(null)
  const inProgress = useRef(false)
  const isMounted = useRef(false)

  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
      onBusyChange(false)
    }
  }, [onBusyChange])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setState({ status: 'loading' })

    listMyInvitations(userId, controller.signal)
      .then((invitations) => {
        if (active) setState({ status: 'ready', invitations })
      })
      .catch((cause: unknown) => {
        if (!active) return
        setState({
          status: 'error',
          message: cause instanceof Error ? cause.message : 'Davetler yüklenemedi.',
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [userId, reload])

  async function respond(invitationId: number, action: 'accept' | 'reject') {
    if (inProgress.current) return
    inProgress.current = true
    setBusyId(invitationId)
    onBusyChange(true)
    setError('')
    setMessage('')

    try {
      const result = await respondToInvitation(userId, invitationId, action)
      if (!isMounted.current) return
      setState((previous) => previous.status === 'ready' ? {
        status: 'ready',
        invitations: previous.invitations.filter((invitation) => invitation.id !== invitationId),
      } : previous)
      setMessage(result.message)
      if (result.status === 'accepted') {
        setAcceptedProjectId(result.project_id)
        onMembershipChanged()
      }
    } catch (cause) {
      if (!isMounted.current) return
      setError(cause instanceof Error ? cause.message : 'Davet yanıtlanamadı.')
    } finally {
      inProgress.current = false
      if (isMounted.current) {
        setBusyId(null)
        onBusyChange(false)
      }
    }
  }

  const isBusy = busyId !== null

  return (
    <section aria-label="Gelen proje davetleri">
      {message && <p className="form-message" role="status">{message}</p>}
      {error && <p className="form-message form-error" role="alert">{error}</p>}
      {state.status === 'loading' && <p role="status">Davetler yükleniyor…</p>}
      {state.status === 'error' && <p className="form-message form-error" role="alert">{state.message}</p>}
      {state.status === 'ready' && (
        state.invitations.length === 0 ? <p>Bekleyen proje davetin bulunmuyor.</p> : (
          state.invitations.map((invitation) => (
            <article
              className="project-preview"
              key={invitation.id}
              aria-labelledby={`invitation-${invitation.id}-title`}
            >
              <h2 id={`invitation-${invitation.id}-title`}>{invitation.project_title}</h2>
              <p><strong>Davet edilen adres:</strong> {invitation.invitee_email}</p>
              <p><strong>Projedeki rolün:</strong> {invitation.role === 'viewer' ? 'Görüntüleyici' : 'Araştırmacı'}</p>
              <nav className="projects-nav" aria-label={`${invitation.project_title} davetini yanıtla`}>
                <button type="button" disabled={isBusy} onClick={() => { void respond(invitation.id, 'accept') }}>
                  {busyId === invitation.id ? 'Yanıtlanıyor…' : 'Kabul Et'}
                </button>
                <button type="button" disabled={isBusy} onClick={() => { void respond(invitation.id, 'reject') }}>
                  Reddet
                </button>
              </nav>
            </article>
          ))
        )
      )}

      <nav className="projects-nav" aria-label="Davet ekranı işlemleri">
        {acceptedProjectId !== null && (
          <button type="button" disabled={isBusy} onClick={() => onOpenProject(acceptedProjectId)}>
            Kabul Edilen Projeyi Aç
          </button>
        )}
        <button
          type="button"
          disabled={isBusy}
          onClick={() => { setError(''); setMessage(''); setReload((value) => value + 1) }}
        >
          Davetleri Yenile
        </button>
        <button type="button" disabled={isBusy} onClick={onBack}>Projelerime Dön</button>
      </nav>
    </section>
  )
}

export default InvitationsPanel
