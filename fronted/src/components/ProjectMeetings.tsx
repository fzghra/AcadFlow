import { useEffect, useId, useRef, useState } from 'react'
import { listProjectMembers, ProjectApiError } from '../services/projectService'
import { createMeeting, listMeetings, listMeetingActions, MeetingApiError, MeetingSaveUnknown, updateMeeting } from '../services/meetingService'
import type { ProjectMember } from '../types/project'
import type { Meeting, MeetingDecision, MeetingDraft, MeetingInput } from '../types/meeting'
import { formatMeetingDate, meetingDateInput, meetingInputTimestamp, meetingLink } from '../utils/meetingDate'
import './ProjectMeetings.css'
import MeetingCalendar from './MeetingCalendar'
import MeetingCollaboration from './MeetingCollaboration'
import TaskDetails from './TaskDetails'
import { statusNames } from '../utils/taskDraft'

type Props = {
  userId: number
  projectId: number
  projectTitle: string
  members: ProjectMember[]
  onBack: () => void
  onBusyChange: (value: boolean) => void
}
type Form = { kind: 'create' } | { kind: 'edit'; original: Meeting } | { kind: 'notes'; original: Meeting }
const emptyDraft = (): MeetingDraft => ({ title: '', agenda: '', scheduled_at: '', location_or_link: '', notes: '' })
const draftOf = (row: Meeting): MeetingDraft => ({
  title: row.title, agenda: row.agenda ?? '', scheduled_at: meetingDateInput(row.scheduled_at),
  location_or_link: row.location_or_link ?? '', notes: row.notes ?? '',
})
const editable = (members: ProjectMember[], userId: number) => members.some((member) =>
  member.user_id === userId && ['owner', 'researcher'].includes(member.role))
const forbidden = (cause: unknown) => (cause instanceof MeetingApiError || cause instanceof ProjectApiError)
  && [401, 403].includes(cause.status)
const failMessage = (cause: unknown) => cause instanceof Error ? cause.message : 'Toplantı işlemi tamamlanamadı.'

function ProjectMeetingsScreen({ userId, projectId, projectTitle, members, onBack, onBusyChange }: Props) {
  const prefix = useId()
  const [rows, setRows] = useState<Meeting[]>([])
  const [actions, setActions] = useState<MeetingDecision[]>([])
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [taskId, setTaskId] = useState<number | null>(null)
  const [collabBusy, setCollabBusy] = useState(false)
  const collabPending = useRef(false)
  const [verifiedMembers, setVerifiedMembers] = useState<ProjectMember[]>([])
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [needsRefresh, setNeedsRefresh] = useState(true)
  const [unknown, setUnknown] = useState(false)
  const [checkedAfterUnknown, setCheckedAfterUnknown] = useState(false)
  const [form, setForm] = useState<Form | null>(null)
  const [draft, setDraft] = useState<MeetingDraft>(emptyDraft)
  const [selected, setSelected] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [period, setPeriod] = useState('all')
  const active = useRef(false)
  const pending = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const busyCallback = useRef(onBusyChange)
  busyCallback.current = onBusyChange
  const canWrite = editable(members, userId) && editable(verifiedMembers, userId)
  const allBusy = busy || collabBusy
  const blocked = allBusy || needsRefresh || unknown
  const selectedRow = rows.find((row) => row.id === selected)

  function setWorking(value: boolean) {
    pending.current = value
    if (active.current) { setBusy(value); busyCallback.current(value || collabPending.current) }
  }

  function clearProtected() {
    setRows([]); setActions([]); setVerifiedMembers([]); setReady(false); setSelected(null)
    setForm(null); setDraft(emptyDraft()); setNeedsRefresh(true); setMessage('')
  }

  async function load(signal: AbortSignal) {
    const [currentMembers, currentRows, currentActions] = await Promise.all([
      listProjectMembers(userId, projectId, signal), listMeetings(userId, projectId, signal),
      listMeetingActions(userId, projectId, signal),
    ])
    if (!currentMembers.some((member) => member.user_id === userId)) {
      throw new MeetingApiError('Bu projenin toplantılarına erişimin bulunmuyor.', 403)
    }
    if (active.current && !signal.aborted) {
      setVerifiedMembers(currentMembers); setRows(currentRows); setActions(currentActions); setReady(true); setNeedsRefresh(false)
      setSelected((id) => currentRows.some((row) => row.id === id) ? id : null)
    }
    return { members: currentMembers, rows: currentRows }
  }

  async function refresh() {
    if (pending.current || collabPending.current) return
    const operation = new AbortController()
    controller.current = operation
    setWorking(true); setError('')
    try {
      await load(operation.signal)
      if (active.current && !operation.signal.aborted && unknown) setCheckedAfterUnknown(true)
    } catch (cause) {
      if (!active.current || operation.signal.aborted) return
      if (forbidden(cause)) clearProtected()
      setNeedsRefresh(true); setError(failMessage(cause))
    } finally {
      if (active.current && !operation.signal.aborted) setWorking(false)
    }
  }

  useEffect(() => {
    active.current = true
    if (members.some((member) => member.user_id === userId)) void refresh()
    else { setError('Bu projenin toplantılarına erişimin bulunmuyor.'); setNeedsRefresh(true) }
    return () => {
      active.current = false
      controller.current?.abort()
      pending.current = false
      busyCallback.current(false)
    }
    // The wrapper remounts this screen for a different account, project or role.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openForm(next: Form) {
    if (blocked || !canWrite || pending.current) return
    setForm(next); setDraft(next.kind === 'create' ? emptyDraft() : draftOf(next.original))
    setError(''); setMessage('')
  }

  function change(name: keyof MeetingDraft, value: string) {
    setDraft((current) => ({ ...current, [name]: value })); setError('')
  }

  function payload(): Partial<MeetingInput> {
    if (form?.kind === 'notes') return { notes: draft.notes.trim() || null }
    if (!draft.title.trim()) throw new Error('Toplantı başlığı boş bırakılamaz.')
    const result: MeetingInput = {
      title: draft.title.trim(), agenda: draft.agenda.trim() || null,
      scheduled_at: meetingInputTimestamp(draft.scheduled_at),
      location_or_link: draft.location_or_link.trim() || null, notes: draft.notes.trim() || null,
    }
    if (form?.kind !== 'edit') return result
    const changed: Partial<MeetingInput> = {}
    if (result.title !== form.original.title) changed.title = result.title
    for (const key of ['agenda', 'location_or_link', 'notes'] as const) {
      if (result[key] !== form.original[key]) changed[key] = result[key]
    }
    if (draft.scheduled_at !== meetingDateInput(form.original.scheduled_at)) changed.scheduled_at = result.scheduled_at
    if (!Object.keys(changed).length) throw new Error('Kaydedilecek değişiklik bulunmuyor.')
    return changed
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || blocked || !canWrite || !form) return
    let body: Partial<MeetingInput>
    try { body = payload() } catch (cause) { setError(failMessage(cause)); return }
    const operation = new AbortController()
    controller.current = operation
    setWorking(true); setError(''); setMessage('')
    let saved: Meeting | undefined
    try {
      const fresh = await load(operation.signal)
      if (!active.current || operation.signal.aborted) return
      if (!editable(fresh.members, userId)) {
        setForm(null); setDraft(emptyDraft())
          throw new Error('Toplantı düzenleme yetkin değişmiş. Güncel kayıtları görüntüleyebilirsin.')
      }
      if (form.kind !== 'create') {
        const current = fresh.rows.find((row) => row.id === form.original.id)
        if (!current || JSON.stringify(current) !== JSON.stringify(form.original)) {
          setForm(null); setDraft(emptyDraft())
          throw new Error('Toplantı başka bir işlemde değişmiş. Güncel kaydı açıp değişikliklerini yeniden gir.')
        }
      }
      saved = form.kind === 'create'
        ? await createMeeting(userId, projectId, body as MeetingInput, operation.signal)
        : await updateMeeting(userId, projectId, form.original.id, body, operation.signal)
      if (!active.current || operation.signal.aborted) return
      const receipt = saved
      setRows((current) => [...current.filter((row) => row.id !== receipt.id), receipt]
        .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at) || a.id - b.id))
      setReady(true); setSelected(saved.id); setForm(null); setDraft(emptyDraft())
      setMessage(form.kind === 'create' ? `“${saved.title}” toplantısı kaydedildi.`
        : form.kind === 'notes' ? 'Tutanak ve kararlar kaydedildi.' : 'Toplantı bilgileri güncellendi.')
      setNeedsRefresh(true)
      await load(operation.signal)
    } catch (cause) {
      if (!active.current || operation.signal.aborted) return
      if (forbidden(cause)) clearProtected()
      if (cause instanceof MeetingSaveUnknown) {
        setUnknown(true); setCheckedAfterUnknown(false); setNeedsRefresh(true)
      }
      if (saved) setNeedsRefresh(true)
      setError(saved ? `Kayıt başarılı; güncel liste alınamadı. ${failMessage(cause)}` : failMessage(cause))
    } finally {
      if (active.current && !operation.signal.aborted) setWorking(false)
    }
  }

  if (taskId !== null) return <TaskDetails userId={userId} projectId={projectId} projectTitle={projectTitle}
    taskId={taskId} members={verifiedMembers} onBack={() => { setTaskId(null); void refresh() }}
    backLabel="Toplantılara Dön" onOpenTask={setTaskId} onBusyChange={onBusyChange} />

  const now = Date.now()
  const shown = rows.filter((row) => {
    if (period === 'upcoming' && Date.parse(row.scheduled_at) < now) return false
    if (period === 'past' && Date.parse(row.scheduled_at) >= now) return false
    const query = search.trim().toLocaleLowerCase('tr-TR')
    return !query || [row.title, row.agenda, row.notes, row.location_or_link].some((value) => value?.toLocaleLowerCase('tr-TR').includes(query))
  })

  return <section className="project-meetings" aria-labelledby={`${prefix}-heading`}>
    <header className="meetings-heading">
      <div><h2 id={`${prefix}-heading`}>Toplantılar ve Tutanaklar</h2><p>{projectTitle}</p></div>
      <button type="button" disabled={allBusy || !members.some((member) => member.user_id === userId)}
        onClick={() => { void refresh() }}>Toplantıları Yenile</button>
    </header>
    <p className="meetings-zone">Tarih ve saatler Türkiye saatine göre gösterilir.</p>
    {busy && <p role="status">Toplantı işlemi sürüyor…</p>}
    {message && <p className="form-message" role="status">{message}</p>}
    {error && <p className="form-message form-error" role="alert">{error}</p>}
    {unknown && <div className="meetings-recovery">
      <p>Kayıt sonucu belirsiz. Toplantıları yenileyip ilgili kaydı kontrol et.</p>
      {checkedAfterUnknown && !needsRefresh && <button type="button" disabled={allBusy} onClick={() => {
        setUnknown(false); setCheckedAfterUnknown(false); setForm(null); setDraft(emptyDraft()); setError('')
      }}>Kontrol Ettim, Formu Kapat</button>}
    </div>}
    {ready && !canWrite && <p>Bu projede toplantıları ve tutanakları görüntüleyebilirsin.</p>}

    {ready && (!form || unknown) && <>
      <div className="meeting-actions" aria-label="Toplantı görünümü">
        <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>Liste</button>
        <button type="button" aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>Takvim</button>
      </div>
      {view === 'calendar' && <MeetingCalendar meetings={rows} disabled={allBusy} onSelect={setSelected} />}
      {canWrite && <button type="button" disabled={blocked} onClick={() => openForm({ kind: 'create' })}>Yeni Toplantı</button>}
      <div className="meetings-filters">
        <label htmlFor={`${prefix}-search`}>Toplantılarda ara
          <input id={`${prefix}-search`} type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label htmlFor={`${prefix}-period`}>Zaman aralığı
          <select aria-label="Zaman aralığı" id={`${prefix}-period`} value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="all">Tüm toplantılar</option><option value="upcoming">Yaklaşan toplantılar</option><option value="past">Geçmiş toplantılar</option>
          </select>
        </label>
      </div>
      <p>{shown.length} toplantı</p>
      {rows.length === 0 && <p>Bu proje için henüz toplantı oluşturulmadı.</p>}
      {rows.length > 0 && shown.length === 0 && <p>Seçtiğin arama ve zaman aralığında toplantı bulunamadı.</p>}
      <div className="meeting-records">
        {shown.map((row) => <article className="meeting-record" key={row.id} aria-labelledby={`${prefix}-row-${row.id}`}>
          <span className={`meeting-badge${row.notes?.trim() ? ' has-notes' : ''}`}>{row.notes?.trim() ? 'Tutanak eklendi' : 'Tutanak bekliyor'}</span>
          <h3 id={`${prefix}-row-${row.id}`}>{row.title}</h3>
          <p><time dateTime={row.scheduled_at}>{formatMeetingDate(row.scheduled_at)}</time></p>
          <p>{row.location_or_link || 'Yer veya bağlantı belirtilmedi'}</p>
          <button type="button" aria-label={`“${row.title}” toplantısını aç`} disabled={allBusy}
            aria-pressed={selected === row.id} onClick={() => setSelected(row.id)}>Ayrıntıyı Aç</button>
        </article>)}
      </div>
      {selectedRow && <article className="meeting-detail" aria-labelledby={`${prefix}-detail`}>
        <h3 id={`${prefix}-detail`}>{selectedRow.title}</h3>
        <p><strong>Tarih ve saat:</strong> {formatMeetingDate(selectedRow.scheduled_at)}</p>
        <p><strong>Oluşturan:</strong> {selectedRow.creator_name}</p>
        <p><strong>Yer veya bağlantı:</strong> {selectedRow.location_or_link || 'Belirtilmedi'}</p>
        {meetingLink(selectedRow.location_or_link) && <a href={meetingLink(selectedRow.location_or_link)!} target="_blank" rel="noopener noreferrer">Toplantı Bağlantısını Aç</a>}
        <h4>Gündem</h4><p className="meeting-text">{selectedRow.agenda || 'Gündem eklenmedi.'}</p>
        <h4>Tutanak ve kararlar</h4><p className="meeting-text">{selectedRow.notes || 'Toplantı tutanağı henüz eklenmedi.'}</p>
        {canWrite && <div className="meeting-actions">
          <button type="button" disabled={blocked} onClick={() => openForm({ kind: 'edit', original: selectedRow })}>Toplantıyı Düzenle</button>
          <button type="button" disabled={blocked} onClick={() => openForm({ kind: 'notes', original: selectedRow })}>Tutanak ve Kararları Düzenle</button>
        </div>}
        <MeetingCollaboration userId={userId} projectId={projectId} meetingId={selectedRow.id}
          members={verifiedMembers} disabled={busy || needsRefresh || unknown} onOpenTask={setTaskId}
          onAccessDenied={() => { clearProtected(); setError('Toplantı erişimin değişmiş. Bilgileri yenile.') }}
          onTaskLinked={(decision) => setActions((current) => [decision, ...current.filter((row) => row.id !== decision.id)])}
          onBusyChange={(value) => {
            collabPending.current = value; setCollabBusy(value); busyCallback.current(value || pending.current)
          }} />
      </article>}
      <section className="meeting-detail" aria-label="Toplantı kararlarının ilerlemesi">
        <h3>Önceki Toplantıların Görevleri</h3>
        <p>Kararlardan oluşan görevlerin güncel durumu burada izlenir.</p>
        {actions.length === 0 && <p>Henüz göreve dönüştürülen karar bulunmuyor.</p>}
        {actions.map((decision) => <article className="meeting-decision" key={decision.id}>
          <h4>{decision.meeting_title}</h4><p className="meeting-text">{decision.content}</p>
          <p>{decision.task?.title} · {decision.task && (Object.hasOwn(statusNames, decision.task.status) ? statusNames[decision.task.status]! : decision.task.status)}</p>
          <p>Sorumlu: {decision.task?.assignee_name || 'Atanmadı'}</p>
          {decision.task && <button type="button" disabled={allBusy} onClick={() => setTaskId(decision.task!.id)}>Görevin İlerlemesini Aç</button>}
        </article>)}
      </section>
    </>}

    {form && canWrite && <form className="meeting-form" aria-labelledby={`${prefix}-form-title`} onSubmit={(event) => { void save(event) }}>
      <h3 id={`${prefix}-form-title`}>{form.kind === 'create' ? 'Yeni Toplantı' : form.kind === 'notes' ? 'Tutanak ve Kararları Düzenle' : 'Toplantıyı Düzenle'}</h3>
      {form.kind === 'notes' ? <p>{form.original.title} · {formatMeetingDate(form.original.scheduled_at)}</p> : <>
        <label htmlFor={`${prefix}-title`}>Toplantı başlığı</label>
        <input id={`${prefix}-title`} name="title" required value={draft.title} disabled={blocked} onChange={(event) => change('title', event.target.value)} />
        <label htmlFor={`${prefix}-scheduled`}>Tarih ve saat (Türkiye saati)</label>
        <input id={`${prefix}-scheduled`} name="scheduled_at" type="datetime-local" required value={draft.scheduled_at} disabled={blocked} onChange={(event) => change('scheduled_at', event.target.value)} />
        <label htmlFor={`${prefix}-location`}>Yer veya toplantı bağlantısı (isteğe bağlı)</label>
        <input id={`${prefix}-location`} name="location_or_link" value={draft.location_or_link} disabled={blocked} onChange={(event) => change('location_or_link', event.target.value)} />
        <label htmlFor={`${prefix}-agenda`}>Gündem (isteğe bağlı)</label>
        <textarea id={`${prefix}-agenda`} name="agenda" rows={4} value={draft.agenda} disabled={blocked} onChange={(event) => change('agenda', event.target.value)} />
      </>}
      <label htmlFor={`${prefix}-notes`}>Tutanak ve kararlar (isteğe bağlı)</label>
      <textarea id={`${prefix}-notes`} name="notes" rows={7} value={draft.notes} disabled={blocked} onChange={(event) => change('notes', event.target.value)}
        placeholder="Görüşülen konuları, alınan kararları ve sonraki adımları yaz." />
      <div className="meeting-actions">
        <button type="submit" disabled={blocked}>{busy ? 'Kaydediliyor…' : form.kind === 'create' ? 'Toplantıyı Kaydet' : 'Değişiklikleri Kaydet'}</button>
        <button type="button" disabled={busy || unknown} onClick={() => { setForm(null); setDraft(emptyDraft()); setError('') }}>Vazgeç</button>
      </div>
    </form>}
    <nav className="projects-nav" aria-label="Toplantı ekranından dönüş">
      <button type="button" disabled={allBusy} onClick={onBack}>Proje Ayrıntılarına Dön</button>
    </nav>
  </section>
}

function ProjectMeetings(props: Props) {
  const role = props.members.find((member) => member.user_id === props.userId)?.role ?? 'none'
  return <ProjectMeetingsScreen key={`${props.userId}:${props.projectId}:${role}`} {...props} />
}

export default ProjectMeetings
