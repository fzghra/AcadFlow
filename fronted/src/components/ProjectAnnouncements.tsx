import { useEffect, useId, useRef, useState } from 'react'
import { listProjectMembers, listProjects } from '../services/projectService'
import { announcementGateway, AnnouncementRejectedError, channelNames, deliveryStatusNames,
  prepareAnnouncement, publishAnnouncement, validateHistory } from '../services/announcementService'
import type { AnnouncementChannel, AnnouncementGateway, AnnouncementInput, AnnouncementRecord, DeliveryStatus } from '../types/announcement'
import type { Project, ProjectMember } from '../types/project'
import { formatMeetingDate } from '../utils/meetingDate'
import './ProjectAnnouncements.css'

type Props = {
  userId: number
  projectId: number
  onBack: () => void
  onBusyChange: (value: boolean) => void
  gateway?: AnnouncementGateway
}
type Context = { status: 'loading' } | { status: 'error'; message: string } | {
  status: 'ready'; members: ProjectMember[]; canCompose: boolean; canSend: boolean
}
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : 'İşlem tamamlanamadı.'
const denied = (cause: unknown) => cause instanceof AnnouncementRejectedError && cause.accessLost
  || typeof cause === 'object' && cause !== null && 'status' in cause && [401, 403].includes(Number(cause.status))

function DeliveryRecord({ record }: { record: AnnouncementRecord }) {
  const recipients = new Set(record.deliveries.map(item => item.user_id)).size
  return <article className="announcement-record">
    <h4>{record.title}</h4>
    <p>{formatMeetingDate(record.created_at)} · {recipients} alıcı</p>
    <p className="announcement-content">{record.content}</p>
    <ul className="announcement-status-summary" aria-label="Gönderim sonuçları">
      {Object.entries(deliveryStatusNames).map(([status, label]) => {
        const count = record.deliveries.filter(item => item.status === status).length
        return count > 0 && <li key={status}>{label}: {count}</li>
      })}
    </ul>
    <details>
      <summary>Alıcı bazında sonuçları göster</summary>
      <ul className="announcement-deliveries">
        {record.deliveries.map(item => <li key={`${item.user_id}:${item.channel}`}>
          <strong>{item.full_name}</strong>
          <span>{channelNames[item.channel]} · {deliveryStatusNames[item.status]}</span>
          <span>Deneme sayısı: {item.attempts} · {formatMeetingDate(item.updated_at)}</span>
          {item.error && <span className="announcement-error">{item.error}</span>}
        </li>)}
      </ul>
    </details>
  </article>
}

function AnnouncementScreen({ userId, projectId, projectTitle, gateway, onBusyChange }: {
  userId: number; projectId: number; projectTitle: string; gateway: AnnouncementGateway
  onBusyChange: (value: boolean) => void
}) {
  const prefix = useId()
  const [context, setContext] = useState<Context>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const [records, setRecords] = useState<AnnouncementRecord[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [recipientMode, setRecipientMode] = useState<'project' | 'users'>('project')
  const [selected, setSelected] = useState<number[]>([])
  const [channels, setChannels] = useState<AnnouncementChannel[]>(['email'])
  const [search, setSearch] = useState('')
  const [historySearch, setHistorySearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [preview, setPreview] = useState<AnnouncementInput | null>(null)
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [refreshed, setRefreshed] = useState(false)
  const [receipt, setReceipt] = useState<AnnouncementRecord | null>(null)
  const mounted = useRef(false), busy = useRef(false), nextBusy = useRef(false)
  const writeController = useRef<AbortController | null>(null)
  const nextController = useRef<AbortController | null>(null)
  const busyCallback = useRef(onBusyChange)
  busyCallback.current = onBusyChange

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false; busy.current = false; nextBusy.current = false
      writeController.current?.abort(); nextController.current?.abort(); busyCallback.current(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    nextController.current?.abort(); nextBusy.current = false; setLoadingMore(false)
    setContext({ status: 'loading' }); setRefreshed(false)
    void (async () => {
      try {
        const members = await listProjectMembers(userId, projectId, controller.signal)
        const membership = members.find(member => member.user_id === userId)
        if (!membership) throw new AnnouncementRejectedError('Bu projenin duyurularına erişimin bulunmuyor.', true)
        const canCompose = membership.role === 'owner' || membership.role === 'researcher'
        let canSend = false
        let items: AnnouncementRecord[] = [], nextCursor: string | null = null
        if (gateway.available) {
          const [permissions, page] = await Promise.all([
            gateway.permissions(userId, projectId, controller.signal),
            gateway.history(userId, projectId, null, controller.signal),
          ])
          if (typeof permissions.can_send !== 'boolean') throw new Error('Duyuru yetkisi doğrulanamadı.')
          canSend = permissions.can_send
          const validated = validateHistory(page, projectId)
          items = validated.items; nextCursor = validated.next_cursor
        }
        if (!active) return
        setRecords(items); setCursor(nextCursor)
        setSelected(current => current.filter(value => members.some(member => member.user_id === value)))
        setPreview(null)
        setContext({ status: 'ready', members, canCompose, canSend })
        setRefreshed(gateway.available)
      } catch (cause) {
        if (!active) return
        setContext({ status: 'error', message: errorText(cause) })
        if (denied(cause)) {
          setRecords([]); setReceipt(null); setPreview(null); setTitle(''); setContent(''); setSelected([])
        }
      }
    })()
    return () => { active = false; controller.abort() }
  }, [userId, projectId, gateway, reload])

  function edited() { setPreview(null); setError(''); setMessage(''); setKey(crypto.randomUUID()) }
  function clearDraft() {
    setTitle(''); setContent(''); setSelected([]); setRecipientMode('project'); setChannels(['email'])
    setPreview(null); setKey(crypto.randomUUID()); setError(''); setUncertain(false); setRefreshed(false)
  }
  function prepare(event: React.FormEvent) {
    event.preventDefault()
    if (context.status !== 'ready' || !context.canCompose || busy.current || uncertain) return
    try {
      const recipientIds = recipientMode === 'project' ? context.members.map(member => member.user_id) : selected
      setPreview(prepareAnnouncement({ project_id: projectId, title, content, recipient_user_ids: recipientIds,
        channels, idempotency_key: key }, context.members))
      setError(''); setMessage('')
    } catch (cause) { setError(errorText(cause)) }
  }

  async function send() {
    if (busy.current || uncertain || !preview || context.status !== 'ready' || !context.canSend || !gateway.available) return
    busy.current = true; setSaving(true); busyCallback.current(true); setError(''); setMessage(''); setReceipt(null)
    const controller = new AbortController(); writeController.current = controller
    let sending = false
    try {
      // Recheck authorization and recipients immediately before a real write.
      const [members, permissions] = await Promise.all([
        listProjectMembers(userId, projectId, controller.signal), gateway.permissions(userId, projectId, controller.signal),
      ])
      if (!mounted.current || controller.signal.aborted) return
      if (!members.some(member => member.user_id === userId)) throw new AnnouncementRejectedError('Projeye erişimin kaldırılmış.', true)
      if (permissions.can_send !== true) {
        setContext(current => current.status === 'ready' ? { ...current, canSend: false } : current)
        throw new AnnouncementRejectedError('Duyuru gönderme yetkin değişmiş. Bilgileri yenile.')
      }
      const input = prepareAnnouncement(preview, members)
      if (recipientMode === 'project' && JSON.stringify([...new Set(members.map(member => member.user_id))].sort((a, b) => a - b))
        !== JSON.stringify(input.recipient_user_ids)) {
        setPreview(null)
        throw new AnnouncementRejectedError('Proje üyeleri değişmiş. Bilgileri yenileyip duyuruyu yeniden önizle.')
      }
      sending = true
      const saved = await publishAnnouncement(gateway, userId, input, controller.signal)
      if (!mounted.current || controller.signal.aborted) return
      clearDraft(); setReceipt(saved)
      setMessage('Duyuru kaydedildi. Gönderim sonuçlarını alıcı bazında izleyebilirsin.')
      setReload(value => value + 1)
    } catch (cause) {
      if (!mounted.current || controller.signal.aborted) return
      if (denied(cause)) {
        clearDraft(); setRecords([]); setReceipt(null)
        setContext({ status: 'error', message: errorText(cause) })
      } else if (sending && !(cause instanceof AnnouncementRejectedError)) {
        setUncertain(true); setRefreshed(false)
        setError('Gönderim sonucu belirsiz. Tekrar gönderme; önce geçmişi yenileyip kaydı kontrol et.')
      } else setError(errorText(cause))
    } finally {
      busy.current = false
      if (mounted.current) { setSaving(false); busyCallback.current(false) }
    }
  }

  async function loadMore() {
    if (!gateway.available || !cursor || nextBusy.current || busy.current || context.status !== 'ready') return
    const controller = new AbortController(); nextController.current = controller
    nextBusy.current = true; setLoadingMore(true); setError('')
    try {
      const page = validateHistory(await gateway.history(userId, projectId, cursor, controller.signal), projectId)
      if (!mounted.current || controller.signal.aborted) return
      if (page.next_cursor === cursor || page.items.some(item => records.some(record => record.id === item.id))) {
        throw new Error('Geçmiş sayfaları tutarsız. Gönderim geçmişini yeniden yükle.')
      }
      setRecords(current => [...current, ...page.items]); setCursor(page.next_cursor)
    } catch (cause) {
      if (mounted.current && !controller.signal.aborted) {
        if (denied(cause)) {
          setRecords([]); setReceipt(null); clearDraft(); setContext({ status: 'error', message: errorText(cause) })
        } else setError(errorText(cause))
      }
    } finally {
      if (!controller.signal.aborted && mounted.current) { nextBusy.current = false; setLoadingMore(false) }
    }
  }

  const formDisabled = saving || uncertain || context.status !== 'ready'
  const query = search.trim().toLocaleLowerCase('tr-TR')
  const historyQuery = historySearch.trim().toLocaleLowerCase('tr-TR')
  const filtered = records.filter(record => (!historyQuery || `${record.title} ${record.content}`.toLocaleLowerCase('tr-TR').includes(historyQuery))
    && (!statusFilter || record.deliveries.some(item => item.status === statusFilter)))

  return <div className="announcement-screen">
    <p><strong>Proje:</strong> {projectTitle}</p>
    {!gateway.available && <div className="announcement-notice" role="status">
      <strong>Duyuru hazırlama açık, gönderim henüz bağlı değil.</strong>
      <p>Alıcılarını seçip duyurunu önizleyebilirsin. İletişim hizmeti bağlandığında gönderim ve geçmiş görüntüleme açılacak.</p>
    </div>}
    {message && <p role="status" className="announcement-success">{message}</p>}
    {error && <p role="alert" className="announcement-error">{error}</p>}
    <button type="button" disabled={context.status === 'loading' || saving || loadingMore}
      onClick={() => setReload(value => value + 1)}>Duyuru Bilgilerini Yenile</button>
    {context.status === 'loading' && <p role="status">Duyuru bilgileri yükleniyor…</p>}
    {context.status === 'error' && <p role="alert" className="announcement-error">{context.message}</p>}
    {uncertain && <div className="announcement-notice">
      <p>Kaydın oluşup oluşmadığını gönderim geçmişinden kontrol et. Form yeniden gönderime kapalı.</p>
      <button type="button" disabled={!refreshed || saving} onClick={() => { clearDraft(); setMessage('Yeni duyuru taslağı açıldı.') }}>
        Geçmişi Kontrol Ettim, Yeni Taslak Aç
      </button>
    </div>}
    {context.status === 'ready' && <>
      {context.canCompose ? <section aria-labelledby={`${prefix}-compose`}>
        <h3 id={`${prefix}-compose`}>Yeni Duyuru</h3>
        <form className="announcement-form" onSubmit={prepare}>
          <label htmlFor={`${prefix}-title`}>Duyuru başlığı</label>
          <input id={`${prefix}-title`} name="announcement_title" value={title} maxLength={200} required disabled={formDisabled}
            onChange={event => { setTitle(event.target.value); edited() }} />
          <label htmlFor={`${prefix}-content`}>Duyuru metni</label>
          <textarea id={`${prefix}-content`} name="announcement_content" value={content} rows={6} maxLength={10000} required disabled={formDisabled}
            onChange={event => { setContent(event.target.value); edited() }} />
          <fieldset disabled={formDisabled}>
            <legend>Alıcılar</legend>
            <label className="announcement-choice"><input type="radio" name={`${prefix}-mode`} value="project" checked={recipientMode === 'project'}
              onChange={() => { setRecipientMode('project'); edited() }} />Tüm proje üyeleri ({context.members.length})</label>
            <label className="announcement-choice"><input type="radio" name={`${prefix}-mode`} value="users" checked={recipientMode === 'users'}
              onChange={() => { setRecipientMode('users'); edited() }} />Belirli kullanıcıları seç</label>
            {recipientMode === 'users' && <>
              <label htmlFor={`${prefix}-member-search`}>Üyelerde ara</label>
              <input id={`${prefix}-member-search`} type="search" value={search} onChange={event => setSearch(event.target.value)} />
              <div className="announcement-actions">
                <button type="button" onClick={() => { setSelected(context.members.map(member => member.user_id)); edited() }}>Tüm Üyeleri Seç</button>
                <button type="button" onClick={() => { setSelected([]); edited() }}>Seçimi Temizle</button>
              </div>
              <p>Seçili alıcı: {selected.length}</p>
              <div className="announcement-members">
                {context.members.filter(member => `${member.full_name} ${member.email}`.toLocaleLowerCase('tr-TR').includes(query)).map(member =>
                  <label className="announcement-member" key={member.user_id}>
                    <input type="checkbox" aria-label={`${member.full_name} · ${member.email}`} checked={selected.includes(member.user_id)}
                      onChange={event => { setSelected(current => event.target.checked ? [...current, member.user_id] : current.filter(id => id !== member.user_id)); edited() }} />
                    <span><strong>{member.full_name}</strong><span>{member.email}</span></span>
                  </label>)}
                {!context.members.some(member => `${member.full_name} ${member.email}`.toLocaleLowerCase('tr-TR').includes(query)) && <p>Aramaya uygun üye bulunamadı.</p>}
              </div>
            </>}
          </fieldset>
          <fieldset disabled={formDisabled}>
            <legend>Gönderim kanalları</legend>
            {(['email', 'app'] as const).map(channel => <label className="announcement-choice" key={channel}>
              <input type="checkbox" checked={channels.includes(channel)} onChange={event => {
                setChannels(current => event.target.checked ? [...current, channel] : current.filter(value => value !== channel)); edited()
              }} />{channelNames[channel]}
            </label>)}
          </fieldset>
          <button type="submit" disabled={formDisabled}>Duyuruyu Önizle</button>
        </form>
        {preview && <article className="announcement-preview" aria-label="Duyuru önizlemesi">
          <p className="announcement-label">Önizleme · Henüz gönderilmedi</p>
          <h4>{preview.title}</h4><p className="announcement-content">{preview.content}</p>
          <p><strong>Alıcı sayısı:</strong> {preview.recipient_user_ids.length}</p>
          <ul>{context.members.filter(member => preview.recipient_user_ids.includes(member.user_id)).map(member => <li key={member.user_id}>{member.full_name}</li>)}</ul>
          <p><strong>Kanallar:</strong> {preview.channels.map(channel => channelNames[channel]).join(', ')}</p>
          <button type="button" disabled={formDisabled || loadingMore || !gateway.available || !context.canSend} onClick={() => { void send() }}>
            {saving ? 'Duyuru kaydediliyor…' : 'Duyuruyu Gönder'}
          </button>
          {gateway.available && !context.canSend && <p>Bu projede duyuru gönderme yetkin bulunmuyor.</p>}
        </article>}
      </section> : <p>Bu projede duyuru hazırlama yetkin bulunmuyor. Gönderim geçmişini görüntüleyebilirsin.</p>}
      <section aria-labelledby={`${prefix}-history`}>
        <h3 id={`${prefix}-history`}>Gönderim Geçmişi</h3>
        <p>“Sağlayıcı kabul etti” gönderimin kabul edildiğini gösterir. Teslim ve okunma, ayrı bir doğrulama geldiğinde gösterilir.</p>
        {!gateway.available ? <p>Gönderim geçmişi, iletişim hizmeti bağlandığında burada görünecek.</p> : <>
          <div className="announcement-history-filters">
            <label>Geçmişte ara<input type="search" value={historySearch} onChange={event => setHistorySearch(event.target.value)} /></label>
            <label>Gönderim durumu<select value={statusFilter} onChange={event => setStatusFilter(event.target.value as DeliveryStatus | '')}>
              <option value="">Tüm durumlar</option>
              {Object.entries(deliveryStatusNames).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
            </select></label>
          </div>
          {!filtered.length && <p>{records.length ? 'Bu filtrelere uygun gönderim bulunmuyor.' : 'Henüz bir duyuru kaydı bulunmuyor.'}</p>}
          {filtered.map(record => <DeliveryRecord key={record.id} record={record} />)}
          {cursor && <button type="button" disabled={saving || loadingMore} onClick={() => { void loadMore() }}>
            {loadingMore ? 'Geçmiş yükleniyor…' : 'Daha Eski Gönderimleri Göster'}
          </button>}
        </>}
      </section>
    </>}
    {receipt && (context.status !== 'ready' || !records.some(item => item.id === receipt.id)) && <section aria-label="Doğrulanan yeni duyuru kaydı">
      <h3>Kaydedilen Duyuru</h3><DeliveryRecord record={receipt} />
    </section>}
  </div>
}

function AnnouncementsPage({ userId, projectId, onBack, onBusyChange, gateway = announcementGateway }: Props) {
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProject, setSelectedProject] = useState(projectId)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const busyCallback = useRef(onBusyChange)
  busyCallback.current = onBusyChange
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    setLoaded(false); setError('')
    void listProjects(userId, controller.signal).then(value => {
      if (!active) return
      if (!value.some(project => project.id === selectedProject)) throw new Error('Seçilen projeye erişimin bulunmuyor.')
      setProjects(value); setLoaded(true)
    }).catch(cause => { if (active) { setProjects([]); setError(errorText(cause)) } })
    return () => { active = false; controller.abort() }
  }, [userId, reload]) // Project changes use the already authorized list and re-read memberships below.
  const project = projects.find(value => value.id === selectedProject)
  return <section className="project-announcements" aria-label="Proje duyuruları">
    <header><p className="announcement-label">Ekip iletişimi</p><h2>Duyurular ve Gönderim Geçmişi</h2></header>
    <nav className="announcement-actions" aria-label="Duyuru ekranından dönüş">
      <button type="button" disabled={busy} onClick={onBack}>Proje Ayrıntılarına Dön</button>
    </nav>
    {error && <div><p role="alert" className="announcement-error">{error}</p>
      <button type="button" onClick={() => setReload(value => value + 1)}>Projeleri Yeniden Yükle</button></div>}
    {!loaded && !error && <p role="status">Projeler yükleniyor…</p>}
    {loaded && project && <>
      <label className="announcement-project-label">Duyuru projesi
        <select value={selectedProject} disabled={busy} onChange={event => setSelectedProject(Number(event.target.value))}>
          {projects.map(value => <option key={value.id} value={value.id}>{value.title}</option>)}
        </select>
      </label>
      <AnnouncementScreen key={`${userId}:${selectedProject}`} userId={userId} projectId={selectedProject} projectTitle={project.title}
        gateway={gateway} onBusyChange={value => { setBusy(value); busyCallback.current(value) }} />
    </>}
  </section>
}

export default function ProjectAnnouncements(props: Props) {
  return <AnnouncementsPage key={`${props.userId}:${props.projectId}`} {...props} />
}
