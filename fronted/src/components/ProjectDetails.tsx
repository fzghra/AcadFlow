import { useEffect, useRef, useState } from 'react'
import { createInvitation, getProject, listProjectMembers } from '../services/projectService'
import type { InvitationRole, ProjectDetail, ProjectMember } from '../types/project'
import ProjectTasks from './ProjectTasks'
import ProjectMeetings from './ProjectMeetings'
import ProjectAnnouncements from './ProjectAnnouncements'

type Props = {
  userId: number
  projectId: number
  onBack: () => void
  onBusyChange: (value: boolean) => void
}

type DetailState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; project: ProjectDetail; members: ProjectMember[] }

function roleName(role: string): string {
  switch (role) {
    case 'owner': return 'Proje sahibi'
    case 'researcher': return 'Araştırmacı'
    case 'viewer': return 'Görüntüleyici'
    default: return role
  }
}

function formatDate(value: string | null): string {
  return value ? value.split('-').reverse().join('.') : 'Belirtilmedi'
}

function formatJoinedAt(value: string): string {
  const withZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`
  const date = new Date(withZone)
  return Number.isNaN(date.getTime())
    ? 'Belirtilmedi'
    : date.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })
}

function ProjectDetailsScreen({ userId, projectId, onBack, onBusyChange }: Props) {
  const [state, setState] = useState<DetailState>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<InvitationRole>('researcher')
  const [isInviting, setIsInviting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showTaskDraft, setShowTaskDraft] = useState(false)
  const [showMeetings, setShowMeetings] = useState(false)
  const [showAnnouncements, setShowAnnouncements] = useState(false)
  const isMounted = useRef(false)
  const inProgress = useRef(false)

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

    Promise.all([
      getProject(userId, projectId, controller.signal),
      listProjectMembers(userId, projectId, controller.signal),
    ])
      .then(([project, members]) => {
        if (active) setState({ status: 'ready', project, members })
      })
      .catch((cause: unknown) => {
        if (!active) return
        setState({
          status: 'error',
          message: cause instanceof Error ? cause.message : 'Proje bilgileri yüklenemedi.',
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [userId, projectId, reload])

  const membership = state.status === 'ready'
    ? state.members.find((member) => member.user_id === userId)
    : undefined
  const canInvite = membership?.role === 'owner'

  async function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canInvite || inProgress.current) return
    inProgress.current = true
    setIsInviting(true)
    onBusyChange(true)
    setError('')
    setMessage('')

    try {
      const invitation = await createInvitation(userId, projectId, email, role)
      if (!isMounted.current) return
      setEmail('')
      setMessage(`Davet oluşturuldu: ${invitation.invitee_email}.`)
    } catch (cause) {
      if (!isMounted.current) return
      setError(cause instanceof Error ? cause.message : 'Davet oluşturulamadı.')
    } finally {
      inProgress.current = false
      if (isMounted.current) {
        setIsInviting(false)
        onBusyChange(false)
      }
    }
  }

  if (showAnnouncements && membership && state.status === 'ready') {
    return <ProjectAnnouncements userId={userId} projectId={projectId}
      onBack={() => setShowAnnouncements(false)} onBusyChange={onBusyChange} />
  }

  if (showMeetings && membership && state.status === 'ready') {
    return <ProjectMeetings userId={userId} projectId={projectId} projectTitle={state.project.title}
      members={state.members} onBack={() => setShowMeetings(false)} onBusyChange={onBusyChange} />
  }

  if (showTaskDraft && membership && state.status === 'ready') {
    return (
      <ProjectTasks
        userId={userId}
        projectId={projectId}
        projectTitle={state.project.title}
        members={state.members}
        onBack={() => setShowTaskDraft(false)}
        onBusyChange={onBusyChange}
      />
    )
  }

  return (
    <section aria-label="Proje bilgileri ve üyeler">
      {state.status === 'loading' && <p role="status">Proje bilgileri yükleniyor…</p>}
      {state.status === 'error' && (
        <div>
          <p className="form-message form-error" role="alert">{state.message}</p>
          <button type="button" onClick={() => setReload((value) => value + 1)}>Yeniden Dene</button>
        </div>
      )}
      {state.status === 'ready' && (
        <>
          <article className="project-preview" aria-labelledby="detail-title">
            <h2 id="detail-title">{state.project.title}</h2>
            <p><strong>Tür:</strong> {state.project.project_type}</p>
            {state.project.description && <p><strong>Açıklama:</strong> {state.project.description}</p>}
            {state.project.objectives && <p><strong>Hedefler:</strong> {state.project.objectives}</p>}
            <p><strong>Başlangıç:</strong> {formatDate(state.project.start_date)}</p>
            <p><strong>Bitiş:</strong> {formatDate(state.project.end_date)}</p>
            {membership && <p><strong>Projedeki rolün:</strong> {roleName(membership.role)}</p>}
            {membership && (
              <div className="projects-nav">
                <button type="button" disabled={isInviting} onClick={() => setShowTaskDraft(true)}>
                  Görevleri Aç
                </button>
                <button type="button" disabled={isInviting} onClick={() => setShowMeetings(true)}>
                  Toplantıları Aç
                </button>
                <button type="button" disabled={isInviting} onClick={() => setShowAnnouncements(true)}>
                  Duyuruları Aç
                </button>
              </div>
            )}
          </article>

          <section className="project-preview" aria-labelledby="members-title">
            <h2 id="members-title">Proje Üyeleri</h2>
            {state.members.length === 0 ? <p>Gösterilecek üye bulunmuyor.</p> : (
              <ul className="project-members">
                {state.members.map((member) => (
                  <li key={member.user_id}>
                    <strong>{member.full_name}</strong>
                    <span>{member.email}</span>
                    <span>{roleName(member.role)}</span>
                    <span>Katılım: {formatJoinedAt(member.joined_at)}</span>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              disabled={isInviting}
              onClick={() => { setError(''); setMessage(''); setReload((value) => value + 1) }}
            >
              Bilgileri Yenile
            </button>
          </section>

          {canInvite && (
            <section className="project-preview" aria-labelledby="invite-title">
              <h2 id="invite-title">Üye Davet Et</h2>
              <p>Davet, bu e-posta adresiyle giriş yapan kullanıcının Davetlerim ekranında görünür.</p>
              <form className="project-invitation-form" onSubmit={(event) => { void invite(event) }}>
                <label htmlFor="invite-email">E-posta</label>
                <input
                  id="invite-email"
                  type="email"
                  name="invitee_email"
                  value={email}
                  onChange={(event) => { setEmail(event.target.value); setError(''); setMessage('') }}
                  required
                  disabled={isInviting}
                />
                <label htmlFor="invite-role">Projedeki rolü</label>
                <select
                  id="invite-role"
                  value={role}
                  disabled={isInviting}
                  onChange={(event) => {
                    const value = event.target.value
                    if (value === 'researcher' || value === 'viewer') setRole(value)
                  }}
                >
                  <option value="researcher">Araştırmacı</option>
                  <option value="viewer">Görüntüleyici</option>
                </select>
                <button type="submit" disabled={isInviting}>
                  {isInviting ? 'Davet oluşturuluyor…' : 'Davet Et'}
                </button>
              </form>
              {error && <p className="form-message form-error" role="alert">{error}</p>}
              {message && <p className="form-message" role="status">{message}</p>}
            </section>
          )}
        </>
      )}

      <nav className="projects-nav" aria-label="Proje ekranından dönüş">
        <button type="button" disabled={isInviting} onClick={onBack}>Projelerime Dön</button>
      </nav>
    </section>
  )
}

function ProjectDetails(props: Props) {
  return <ProjectDetailsScreen key={`${props.userId}:${props.projectId}`} {...props} />
}

export default ProjectDetails
