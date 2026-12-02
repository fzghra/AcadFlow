import { useEffect, useRef, useState } from 'react'
import { listProjectMembers, ProjectApiError } from '../services/projectService'
import { answerMeetingInvitation, createMeetingDecision, createTaskFromDecision, inviteMeetingParticipants,
  listMeetingDecisions, listMeetingParticipants, MeetingApiError, MeetingSaveUnknown } from '../services/meetingService'
import type { ProjectMember } from '../types/project'
import type { DecisionTaskInput, MeetingDecision, MeetingParticipant } from '../types/meeting'
import { statusNames } from '../utils/taskDraft'

type Props = {
  userId: number; projectId: number; meetingId: number; members: ProjectMember[]
  disabled: boolean; onBusyChange: (value: boolean) => void; onOpenTask: (id: number) => void
  onAccessDenied: () => void; onTaskLinked: (decision: MeetingDecision) => void
}
const answerNames = { pending: 'Yanıt bekleniyor', accepted: 'Katılıyor', declined: 'Katılamıyor' }
const emptyTask = (): DecisionTaskInput => ({ title: '', expected_output: '', assignee_id: 0, due_date: '', priority: 'medium' })

function CollaborationScreen({ userId, projectId, meetingId, members, disabled, onBusyChange, onOpenTask, onAccessDenied, onTaskLinked }: Props) {
  const [participants, setParticipants] = useState<MeetingParticipant[]>([])
  const [decisions, setDecisions] = useState<MeetingDecision[]>([])
  const [selectedUsers, setSelectedUsers] = useState<number[]>([])
  const [content, setContent] = useState('')
  const [converting, setConverting] = useState<number | null>(null)
  const [task, setTask] = useState<DecisionTaskInput>(emptyTask)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [needsRefresh, setNeedsRefresh] = useState(true)
  const [unknown, setUnknown] = useState(false)
  const [checked, setChecked] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const active = useRef(false), pending = useRef(false), controller = useRef<AbortController | null>(null)
  const callback = useRef(onBusyChange); callback.current = onBusyChange
  const canWrite = members.some((m) => m.user_id === userId && ['owner', 'researcher'].includes(m.role))
  const blocked = disabled || busy || needsRefresh || unknown
  const ownInvitation = participants.find((row) => row.user_id === userId)
  const explain = (cause: unknown) => cause instanceof Error ? cause.message : 'Toplantı işlemi tamamlanamadı.'
  const deny = (cause: unknown) => (cause instanceof MeetingApiError || cause instanceof ProjectApiError) && [401, 403].includes(cause.status)

  function working(value: boolean) { pending.current = value; if (active.current) { setBusy(value); callback.current(value) } }
  async function read(signal: AbortSignal) {
    const [currentParticipants, currentDecisions] = await Promise.all([
      listMeetingParticipants(userId, meetingId, signal), listMeetingDecisions(userId, projectId, meetingId, signal),
    ])
    if (active.current && !signal.aborted) { setParticipants(currentParticipants); setDecisions(currentDecisions); setReady(true); setNeedsRefresh(false) }
    return { participants: currentParticipants, decisions: currentDecisions }
  }
  async function refresh() {
    if (pending.current || disabled) return
    const op = new AbortController(); controller.current = op; working(true); setError('')
    try { await read(op.signal); if (active.current && unknown) setChecked(true) }
    catch (cause) {
      if (!active.current || op.signal.aborted) return
      setNeedsRefresh(true); setError(explain(cause))
      if (deny(cause)) { setParticipants([]); setDecisions([]); setReady(false); onAccessDenied() }
    } finally { if (active.current && !op.signal.aborted) working(false) }
  }
  useEffect(() => {
    active.current = true
    // Read independently of the parent's initial refresh; writes remain disabled by the parent.
    const op = new AbortController(); controller.current = op
    void read(op.signal).catch((cause: unknown) => {
      if (active.current && !op.signal.aborted) {
        setError(explain(cause))
        if (deny(cause)) onAccessDenied()
      }
    })
    return () => { active.current = false; controller.current?.abort(); callback.current(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function mutate(kind: 'invite' | 'answer' | 'decision' | 'task', answer?: 'accepted' | 'declined') {
    if (pending.current || blocked || kind !== 'answer' && !canWrite) return
    if (kind === 'invite' && !selectedUsers.length) { setError('Davet edilecek üyeleri seç.'); return }
    if (kind === 'decision' && !content.trim()) { setError('Karar metni boş bırakılamaz.'); return }
    const op = new AbortController(); controller.current = op; working(true); setError(''); setMessage('')
    let saved = false
    try {
      const currentMembers = await listProjectMembers(userId, projectId, op.signal)
      const membership = currentMembers.find((m) => m.user_id === userId)
      if (!membership || kind !== 'answer' && !['owner', 'researcher'].includes(membership.role)) throw new MeetingApiError('Bu işlem için yetkin değişmiş. Toplantıyı yeniden aç.', 403)
      if (kind === 'invite' && selectedUsers.some((id) => !currentMembers.some((m) => m.user_id === id))) throw new Error('Seçilen katılımcı artık bu projede değil. Toplantıyı yeniden aç.')
      const current = await read(op.signal)
      if (!active.current || op.signal.aborted) return
      if (kind === 'invite') {
        await inviteMeetingParticipants(userId, meetingId, selectedUsers, op.signal)
      } else if (kind === 'answer') {
        if (!current.participants.some((p) => p.user_id === userId) || !answer) throw new Error('Bu toplantıya davetli değilsin.')
        await answerMeetingInvitation(userId, meetingId, answer, op.signal)
      } else if (kind === 'decision') {
        await createMeetingDecision(userId, projectId, meetingId, content, op.signal)
      } else {
        const decision = current.decisions.find((d) => d.id === converting)
        if (!decision) throw new Error('Karar bulunamadı. Toplantıyı yenile.')
        if (!decision.task) {
          if (!currentMembers.some((m) => m.user_id === task.assignee_id)) throw new Error('Görevin sorumlusu bu projenin üyesi olmalı.')
          const linked = await createTaskFromDecision(userId, projectId, meetingId, decision.id, task, op.signal)
          if (active.current && !op.signal.aborted) onTaskLinked(linked)
        }
      }
      saved = true
      if (!active.current || op.signal.aborted) return
      setMessage(kind === 'invite' ? 'Katılımcı davetleri kaydedildi.' : kind === 'answer' ? 'Katılım yanıtın kaydedildi.'
        : kind === 'decision' ? 'Toplantı kararı kaydedildi.' : 'Kararın görevi hazır. Görevler ekranında da görüntülenebilir.')
      setContent(''); setSelectedUsers([]); setConverting(null); setTask(emptyTask()); setNeedsRefresh(true)
      await read(op.signal)
    } catch (cause) {
      if (!active.current || op.signal.aborted) return
      if (cause instanceof MeetingSaveUnknown) { setUnknown(true); setChecked(false); setNeedsRefresh(true) }
      if (saved) setNeedsRefresh(true)
      if (deny(cause)) { setParticipants([]); setDecisions([]); setReady(false); setContent(''); setSelectedUsers([]); setTask(emptyTask()); setConverting(null); onAccessDenied() }
      setError(saved ? `İşlem kaydedildi; güncel liste alınamadı. ${explain(cause)}` : explain(cause))
    } finally { if (active.current && !op.signal.aborted) working(false) }
  }

  return <section className="meeting-collaboration" aria-label="Toplantı katılımcıları ve kararları">
    <button type="button" disabled={busy || disabled} onClick={() => { void refresh() }}>Katılımcıları ve Kararları Yenile</button>
    {busy && <p role="status">Toplantı kaydı güncelleniyor…</p>}
    {message && <p className="form-message" role="status">{message}</p>}
    {error && <p className="form-message form-error" role="alert">{error}</p>}
    {unknown && <div className="meetings-recovery"><p>Kayıt sonucu belirsiz. Katılımcıları ve kararları yenileyip son kaydı kontrol et.</p>
      {checked && !needsRefresh && <button type="button" disabled={busy || disabled} onClick={() => {
        setUnknown(false); setChecked(false); setContent(''); setSelectedUsers([]); setConverting(null); setTask(emptyTask()); setError('')
      }}>Kontrol Ettim, Formları Temizle</button>}
    </div>}
    {ready && <>
      <h4>Katılımcılar</h4>
      {participants.length === 0 ? <p>Henüz katılımcı davet edilmedi.</p> : <ul className="meeting-participants">
        {participants.map((p) => <li key={p.id}><strong>{p.full_name}</strong> · {answerNames[p.response]}</li>)}
      </ul>}
      {ownInvitation && <div><p>Katılım yanıtın: <strong>{answerNames[ownInvitation.response]}</strong></p>
        <div className="meeting-actions"><button type="button" disabled={blocked} onClick={() => { void mutate('answer', 'accepted') }}>Katılıyorum</button>
          <button type="button" disabled={blocked} onClick={() => { void mutate('answer', 'declined') }}>Katılamıyorum</button></div></div>}
      {canWrite && <form className="meeting-invite-form" onSubmit={(event) => { event.preventDefault(); void mutate('invite') }}>
        <fieldset disabled={blocked}><legend>Proje üyelerini toplantıya davet et</legend>
          {members.filter((m) => !participants.some((p) => p.user_id === m.user_id)).map((m) => <label key={m.user_id}>
            <input type="checkbox" checked={selectedUsers.includes(m.user_id)} onChange={(event) => setSelectedUsers((current) => event.target.checked ? [...current, m.user_id] : current.filter((id) => id !== m.user_id))} />{m.full_name}
          </label>)}
          <button type="submit" disabled={blocked || !selectedUsers.length}>Katılımcıları Davet Et</button>
        </fieldset>
      </form>}
      <h4>Toplantı Kararları</h4>
      {decisions.length === 0 && <p>Henüz ayrı bir karar kaydedilmedi.</p>}
      {decisions.map((d) => <article key={d.id} className="meeting-decision"><p className="meeting-text">{d.content}</p>
        {d.task ? <div><p><strong>Görev:</strong> {d.task.title} · {Object.hasOwn(statusNames, d.task.status) ? statusNames[d.task.status]! : d.task.status}</p>
          <p>Sorumlu: {d.task.assignee_name || 'Atanmadı'} · Son tarih: {d.task.due_date?.split('-').reverse().join('.') || 'Belirtilmedi'}</p>
          <button type="button" disabled={busy || disabled} onClick={() => onOpenTask(d.task!.id)}>Kararın Görevini Aç</button></div>
          : canWrite && <button type="button" disabled={blocked} onClick={() => { setConverting(d.id); setTask({ ...emptyTask(), title: d.content.split('\n')[0] || '' }); setError('') }}>Kararı Göreve Dönüştür</button>}
        {converting === d.id && canWrite && <form className="meeting-form" onSubmit={(event) => { event.preventDefault(); void mutate('task') }}>
          <label>Karar görevinin başlığı<input name="decision_task_title" required value={task.title} disabled={blocked} onChange={(e) => setTask({ ...task, title: e.target.value })} /></label>
          <label>Karar görevinin sorumlusu<select aria-label="Karar görevinin sorumlusu" required value={task.assignee_id || ''} disabled={blocked} onChange={(e) => setTask({ ...task, assignee_id: Number(e.target.value) })}>
            <option value="">Proje üyesi seç</option>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
          </select></label>
          <label>Karar görevinin son tarihi<input name="decision_task_due" type="date" required value={task.due_date} disabled={blocked} onChange={(e) => setTask({ ...task, due_date: e.target.value })} /></label>
          <label>Karar görevinin önceliği<select aria-label="Karar görevinin önceliği" value={task.priority} disabled={blocked} onChange={(e) => setTask({ ...task, priority: e.target.value as DecisionTaskInput['priority'] })}>
            <option value="low">Düşük</option><option value="medium">Orta</option><option value="high">Yüksek</option><option value="critical">Kritik</option>
          </select></label>
          <label>Karar görevinin beklenen çıktısı<textarea name="decision_task_output" required value={task.expected_output} disabled={blocked} onChange={(e) => setTask({ ...task, expected_output: e.target.value })} /></label>
          <div className="meeting-actions"><button type="submit" disabled={blocked}>Karardan Görev Oluştur</button>
            <button type="button" disabled={busy || unknown} onClick={() => setConverting(null)}>Görevden Vazgeç</button></div>
        </form>}
      </article>)}
      {canWrite && <form className="meeting-form" onSubmit={(event) => { event.preventDefault(); void mutate('decision') }}>
        <label>Yeni toplantı kararı<textarea name="decision_content" required value={content} disabled={blocked} onChange={(event) => setContent(event.target.value)} /></label>
        <button type="submit" disabled={blocked}>Kararı Kaydet</button>
      </form>}
    </>}
  </section>
}

function MeetingCollaboration(props: Props) {
  const role = props.members.find((m) => m.user_id === props.userId)?.role ?? 'none'
  return <CollaborationScreen key={`${props.userId}:${props.projectId}:${props.meetingId}:${role}`} {...props} />
}
export default MeetingCollaboration
