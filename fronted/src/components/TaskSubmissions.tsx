import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { getTaskDetail, TaskApiError } from '../services/taskService'
import { checkSubmissionFile, createReview, createSubmission, downloadSubmission, listSubmissions, safeSubmissionUrl,
  submissionDownloadUrl, SubmissionApiError, SubmissionResultUnknownError, uploadSubmission } from '../services/submissionService'
import type { TaskDetail } from '../types/task'
import type { Review, Submission } from '../types/submission'
import { reviewDecisions } from '../types/submission'
import './TaskSubmissions.css'

type Props = {
  userId: number; projectId: number; task: TaskDetail; role: string
  externalBusy: boolean; writeBlocked: boolean; sourceReload: number
  onBusyChange: (busy: boolean) => void
  onLoaded: (task: TaskDetail, hasSubmissions: boolean) => void
  onSyncFailure: (status?: number) => void
}
type ReviewDraft = { submissionId: number; decision: string; score: string; feedback: string }
type Unknown = { kind: 'submission' | 'review'; submissionId?: number }
const decisionName = (value: string) => ({ submitted: 'İnceleme Bekliyor', in_review: 'İnceleme Bekliyor',
  approved: 'Onaylandı', revision_requested: 'Revizyon İstendi' }[value] ?? value)
const dateName = (value: string) => new Date(value).toLocaleString('tr-TR', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul',
})

export default function TaskSubmissions({ userId, projectId, task, role, externalBusy, writeBlocked, sourceReload,
  onBusyChange, onLoaded, onSyncFailure }: Props) {
  const prefix = useId()
  const urlInput = useRef<HTMLInputElement>(null), notesInput = useRef<HTMLTextAreaElement>(null)
  const reviewInput = useRef<HTMLSelectElement>(null)
  const fileInput = useRef<HTMLInputElement>(null), downloadController = useRef<AbortController | null>(null)
  const mounted = useRef(false), inFlight = useRef(false)
  const [items, setItems] = useState<Submission[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false)
  const [readError, setReadError] = useState(''), [saveError, setSaveError] = useState(''), [fieldError, setFieldError] = useState('')
  const [notice, setNotice] = useState(''), [synced, setSynced] = useState(false)
  const [unknown, setUnknown] = useState<Unknown | null>(null), [reconciled, setReconciled] = useState(false)
  const [url, setUrl] = useState(''), [notes, setNotes] = useState(''), [showSubmission, setShowSubmission] = useState(false)
  const [reviewDraft, setReviewDraft] = useState<ReviewDraft | null>(null)
  const [method, setMethod] = useState<'text' | 'file'>('text'), [file, setFile] = useState<File | null>(null)
  const [downloading, setDownloading] = useState(false), [downloadError, setDownloadError] = useState('')
  const latest = items[0]
  const selected = items.find((item) => item.id === selectedId) ?? latest
  const busy = loading || saving || downloading || externalBusy
  const ready = !busy && !writeBlocked && !readError && synced && !unknown
  const owner = role === 'owner'
  const hasWriteRole = owner || role === 'researcher'
  const canSubmit = hasWriteRole && (task.assignee_id === null || task.assignee_id === userId)
  const allowedStatus = ['in_progress', 'revision_requested'].includes(task.status)
  const blockedBy = task.dependencies.filter((item) => item.depends_on_task_status !== 'approved')
  const submitReady = ready && canSubmit && allowedStatus && blockedBy.length === 0
  const reviewReady = ready && owner && task.status === 'in_review' && selected?.id === latest?.id

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; downloadController.current?.abort() }
  }, [])

  async function readAll(signal?: AbortSignal) {
    const controller = new AbortController()
    const cancel = () => controller.abort()
    signal?.addEventListener('abort', cancel, { once: true })
    if (signal?.aborted) controller.abort()
    const timeout = setTimeout(cancel, 20000)
    try {
      const [history, detail] = await Promise.all([
        listSubmissions(userId, task.id, controller.signal), getTaskDetail(userId, projectId, task.id, controller.signal),
      ])
      return { history, detail }
    } catch (cause) {
      if (controller.signal.aborted && !signal?.aborted) throw new Error('Teslim geçmişi zamanında alınamadı. Teslimleri Yenile ile tekrar kontrol et.')
      throw cause
    } finally { clearTimeout(timeout); signal?.removeEventListener('abort', cancel); controller.abort() }
  }
  function applyRead({ history, detail }: Awaited<ReturnType<typeof readAll>>) {
    setItems(history)
    setSelectedId((current) => history.some((item) => item.id === current) ? current : history[0]?.id ?? null)
    setSynced(true); setReadError(''); onLoaded(detail, history.length > 0)
    setReviewDraft((current) => current && detail.status === 'in_review' && history[0]?.id === current.submissionId ? current : null)
  }
  function showReadError(cause: unknown) {
    if ((cause instanceof SubmissionApiError || cause instanceof TaskApiError) && [401, 403, 404].includes(cause.status)) { setItems([]); setSelectedId(null) }
    setReadError(cause instanceof Error ? cause.message : 'Teslim geçmişi yüklenemedi.')
    setSynced(false); onSyncFailure(cause instanceof SubmissionApiError || cause instanceof TaskApiError ? cause.status : undefined)
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    inFlight.current = true; setLoading(true); setSynced(false); setReadError(''); onBusyChange(true)
    readAll(controller.signal).then((data) => { if (active) applyRead(data) })
      .catch((cause: unknown) => { if (active) showReadError(cause) })
      .finally(() => { if (active) { inFlight.current = false; setLoading(false); onBusyChange(false) } })
    return () => { active = false; controller.abort(); downloadController.current?.abort(); inFlight.current = false; onBusyChange(false) }
    // Yükleme görev, kullanıcı, rol veya açık yenileme isteğinde yapılır; sonuç nesnesi döngü başlatmaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, projectId, task.id, role, sourceReload, onBusyChange, onLoaded, onSyncFailure])

  async function refresh() {
    if (inFlight.current || externalBusy) return
    inFlight.current = true; setLoading(true); onBusyChange(true)
    try {
      const data = await readAll()
      if (mounted.current) { applyRead(data); if (unknown) setReconciled(true) }
    } catch (cause) { if (mounted.current) showReadError(cause) }
    finally { inFlight.current = false; if (mounted.current) setLoading(false); onBusyChange(false) }
  }

  async function write<T extends Submission | Review>(kind: Unknown, action: () => Promise<T>, confirm: (result: T) => void) {
    if (inFlight.current || !ready) return
    inFlight.current = true; setSaving(true); setSaveError(''); setFieldError(''); setNotice(''); onBusyChange(true)
    try {
      const saved = await action()
      if (!mounted.current) return
      confirm(saved); setSynced(false)
      try {
        const data = await readAll()
        if (mounted.current) applyRead(data)
      } catch (cause) {
        if (mounted.current) {
          showReadError(cause)
          setSaveError('Kayıt başarılı; güncel görev ve teslim geçmişi yüklenemedi. Teslimleri Yenile ile devam et.')
        }
      }
    } catch (cause) {
      if (!mounted.current) return
      setSaveError(cause instanceof Error ? cause.message : 'Gönderim tamamlanamadı.')
      if (cause instanceof SubmissionResultUnknownError) {
        setUnknown(kind); setSynced(false); setReconciled(false); onSyncFailure()
      }
    } finally { inFlight.current = false; if (mounted.current) setSaving(false); onBusyChange(false) }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!submitReady) return
    if (method === 'file') {
      if (!file) { setFieldError('Yüklemek için PDF veya Word dosyası seç.'); fileInput.current?.focus(); return }
      try { checkSubmissionFile(file) }
      catch (cause) { setFieldError(cause instanceof Error ? cause.message : 'Dosya geçersiz.'); fileInput.current?.focus(); return }
    } else {
      if (!url.trim() && !notes.trim()) { setFieldError('Teslim bağlantısını veya teslim metnini gir.'); notesInput.current?.focus(); return }
      if (url.trim() && !safeSubmissionUrl(url.trim())) { setFieldError('http:// veya https:// ile başlayan geçerli bir bağlantı gir.'); urlInput.current?.focus(); return }
    }
    void write<Submission>({ kind: 'submission' }, async () => {
      const fresh = await readAll()
      if (!mounted.current) throw new Error('Görev ekranı değişti.')
      applyRead(fresh)
      if ((!hasWriteRole || (fresh.detail.assignee_id !== null && fresh.detail.assignee_id !== userId)) || !['in_progress', 'revision_requested'].includes(fresh.detail.status) ||
          fresh.detail.dependencies.some((item) => item.depends_on_task_status !== 'approved')) {
        throw new SubmissionApiError('Görevin sorumlusu, durumu veya bağlı görevleri değişti. Güncel bilgileri kontrol et.', 409)
      }
      const saved = method === 'file' && file ? await uploadSubmission(userId, task.id, file, notes)
        : await createSubmission(userId, task.id, { content_url: url, notes })
      if (saved.version <= (fresh.history[0]?.version ?? 0) || fresh.history.some((item) => item.id === saved.id)) {
        throw new SubmissionResultUnknownError()
      }
      return saved
    }, (saved) => {
      setItems((current) => [saved, ...current.filter((item) => item.id !== saved.id)].sort((a, b) => b.version - a.version))
      setSelectedId(saved.id); setUrl(''); setNotes(''); setFile(null); setShowSubmission(false)
      setNotice(`Teslim v${saved.version} kaydedildi.`)
    })
  }
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reviewReady || !reviewDraft || !latest || reviewDraft.submissionId !== latest.id) return
    const decision = reviewDecisions.find((item) => item === reviewDraft.decision)
    if (!decision) { setFieldError('Onay veya revizyon kararını seç.'); reviewInput.current?.focus(); return }
    const score = reviewDraft.score.trim() === '' ? null : Number(reviewDraft.score)
    if (score !== null && (!/^\d{1,3}$/.test(reviewDraft.score.trim()) || !Number.isInteger(score) || score < 0 || score > 100)) {
      setFieldError('Puanı 0–100 arasında tam sayı olarak gir.'); return
    }
    if (decision === 'revision_requested' && !reviewDraft.feedback.trim()) { setFieldError('İstenen düzeltmeleri açıklama alanına yaz.'); return }
    const id = latest.id
    void write<Review>({ kind: 'review', submissionId: id }, async () => {
      const fresh = await readAll()
      if (!mounted.current) throw new Error('Görev ekranı değişti.')
      applyRead(fresh)
      if (fresh.history[0]?.id !== id) throw new SubmissionApiError('Yeni bir teslim sürümü geldi. Güncel sürümü açıp incele.', 409)
      if (fresh.detail.status !== 'in_review') throw new SubmissionApiError('Görev artık inceleme beklemiyor. Güncel durumu kontrol et.', 400)
      return createReview(userId, id, { decision, score, feedback: reviewDraft.feedback })
    }, (saved) => {
      setItems((current) => current.map((item) => item.id === id ? { ...item, reviews: [...item.reviews, saved] } : item))
      setReviewDraft(null); setNotice('İnceleme kararı kaydedildi.')
    })
  }
  function newDraft() {
    if (busy || !reconciled || !synced || readError) return
    const kind = unknown?.kind
    setUnknown(null); setReconciled(false); setSaveError(''); setFieldError(''); setNotice('')
    setUrl(''); setNotes(''); setFile(null); setReviewDraft(null)
    if (fileInput.current) fileInput.current.value = ''
    if (kind === 'submission') setShowSubmission(true)
  }
  async function download() {
    if (!selected || !submissionDownloadUrl(selected) || busy || inFlight.current) return
    inFlight.current = true; setDownloading(true); setDownloadError(''); onBusyChange(true)
    const controller = new AbortController(); downloadController.current = controller
    try {
      const saved = await downloadSubmission(userId, selected, controller.signal)
      if (!mounted.current || controller.signal.aborted) return
      const href = URL.createObjectURL(saved.blob)
      const anchor = document.createElement('a'); anchor.href = href; anchor.download = saved.fileName
      document.body.append(anchor)
      try { anchor.click() } finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(href), 1000) }
    } catch (cause) {
      if (!mounted.current || controller.signal.aborted) return
      setDownloadError(cause instanceof Error ? cause.message : 'Dosya indirilemedi.')
      if (cause instanceof SubmissionApiError && [401, 403].includes(cause.status)) showReadError(cause)
    } finally {
      if (downloadController.current === controller) downloadController.current = null
      inFlight.current = false
      if (mounted.current) { setDownloading(false); onBusyChange(false) }
    }
  }

  return <section className="task-submissions task-detail-section" aria-labelledby={`${prefix}-heading`}>
    <div className="submission-heading">
      <div><h3 id={`${prefix}-heading`}>Teslimler ve İnceleme</h3><p>{items.length} sürüm · Önceki teslimler ve kararlar birlikte saklanır.</p></div>
      <button type="button" onClick={() => { void refresh() }} disabled={busy}>Teslimleri Yenile</button>
    </div>
    {loading && <p role="status">Teslim geçmişi yükleniyor…</p>}
    {notice && <p className="submission-success" role="status">{notice}</p>}
    {readError && <p className="form-error" role="alert">{readError}</p>}
    {saveError && <p className="form-error" role="alert">{saveError}</p>}
    {downloadError && <p className="form-error" role="alert">{downloadError}</p>}
    {unknown && <div className="submission-attention" role="status">
      <p>{reconciled ? 'Geçmiş yenilendi. Son gönderimin listede olup olmadığını kontrol et.' : 'Son gönderim belirsiz. Teslimleri Yenile ile kaydı kontrol et.'}</p>
      <button type="button" disabled={busy || !reconciled || !synced || Boolean(readError)} onClick={newDraft}>
        {unknown.kind === 'submission' ? 'Yeni Teslim Hazırla' : 'Yeni İnceleme Kararı Hazırla'}
      </button>
    </div>}
    {!loading && !readError && items.length === 0 && <p>Henüz teslim bulunmuyor.</p>}
    {items.length > 0 && <>
      <nav className="submission-versions" aria-label="Teslim sürümleri">
        {items.map((item) => <button key={item.id} type="button" aria-pressed={selected?.id === item.id} disabled={busy}
          onClick={() => { setSelectedId(item.id); setReviewDraft(null); setFieldError(''); setDownloadError('') }}>
          v{item.version}{item.id === latest?.id ? ' · Güncel' : ''}<span>{decisionName(item.status)}</span>
        </button>)}
      </nav>
      {selected && <article className="submission-record" aria-label={`Teslim v${selected.version}`}>
        <header><h4>Teslim v{selected.version}</h4><span className={`submission-badge submission-${reviewDecisions.includes(selected.status as 'approved' | 'revision_requested') ? selected.status : 'submitted'}`}>{decisionName(selected.status)}</span></header>
        <p className="submission-meta">{selected.submitter_name.trim() || `Kullanıcı #${selected.submitted_by}`} · <time dateTime={selected.created_at}>{dateName(selected.created_at)}</time></p>
        {selected.file_name && <div className="submission-content submission-file"><strong>Teslim dosyası</strong><p>{selected.file_name}</p>
          {submissionDownloadUrl(selected) ? <button type="button" disabled={busy || !synced || Boolean(readError)} onClick={() => { void download() }}>
            {downloading ? 'İndiriliyor…' : 'Dosyayı İndir'}</button> : <p>İndirme bilgisi alınamadı. Teslimleri Yenile ile tekrar kontrol et.</p>}
        </div>}
        {selected.content_url && <div className="submission-content"><strong>Teslim bağlantısı</strong><p>
          {safeSubmissionUrl(selected.content_url) ? <a href={safeSubmissionUrl(selected.content_url)!} target="_blank" rel="noopener noreferrer">{selected.content_url}</a> : selected.content_url}
        </p></div>}
        {selected.notes && <div className="submission-content"><strong>Teslim metni ve açıklama</strong><p>{selected.notes}</p></div>}
        <h4>İnceleme geçmişi ({selected.reviews.length})</h4>
        {selected.reviews.length === 0 ? <p>Bu sürüm henüz incelenmedi.</p> : <ol className="submission-reviews">
          {selected.reviews.map((item) => <li key={item.id}><header><strong>{decisionName(item.decision)}</strong><time dateTime={item.created_at}>{dateName(item.created_at)}</time></header>
            <p>{item.reviewer_name.trim() || `Kullanıcı #${item.reviewer_id}`}{item.score !== null ? ` · Puan: ${item.score} / 100` : ''}</p>
            {item.feedback && <p className="submission-feedback">{item.feedback}</p>}
          </li>)}
        </ol>}
        {owner && (selected.id !== latest?.id ? <p>Bu önceki bir sürüm. Yeni inceleme kararı için güncel sürümü aç.</p> :
          task.status !== 'in_review' ? <p>İnceleme kararı yalnız görev İnceleme Bekliyor durumundayken kaydedilebilir.</p> :
          !reviewDraft && <button type="button" disabled={!reviewReady} onClick={() => {
            setShowSubmission(false); setReviewDraft({ submissionId: selected.id, decision: '', score: '', feedback: '' }); setFieldError(''); setSaveError('')
          }}>{selected.reviews.length ? 'Yeni İnceleme Kararı' : 'İnceleme Yap'}</button>)}
        {owner && task.status === 'in_review' && reviewDraft?.submissionId === selected.id && selected.id === latest?.id && <form className="submission-form" onSubmit={review} noValidate>
          <h4>v{selected.version} için inceleme</h4>
          <label htmlFor={`${prefix}-decision`}>İnceleme kararı</label>
          <select id={`${prefix}-decision`} name="review_decision" ref={reviewInput} value={reviewDraft.decision} disabled={!ready}
            onChange={(event) => { setReviewDraft({ ...reviewDraft, decision: event.target.value }); setFieldError('') }}>
            <option value="">Karar seç</option><option value="approved">Onayla</option><option value="revision_requested">Revizyon iste</option>
          </select>
          <label htmlFor={`${prefix}-score`}>Puan (isteğe bağlı, 0–100)</label>
          <input id={`${prefix}-score`} name="review_score" type="number" min="0" max="100" step="1" inputMode="numeric" value={reviewDraft.score} disabled={!ready}
            onChange={(event) => { setReviewDraft({ ...reviewDraft, score: event.target.value }); setFieldError('') }} />
          <label htmlFor={`${prefix}-feedback`}>Değerlendirme ve istenen düzeltmeler</label>
          <textarea id={`${prefix}-feedback`} name="review_feedback" rows={4} value={reviewDraft.feedback} disabled={!ready}
            onChange={(event) => { setReviewDraft({ ...reviewDraft, feedback: event.target.value }); setFieldError('') }} />
          {fieldError && <p className="form-error" role="alert">{fieldError}</p>}
          <div className="submission-actions"><button type="submit" disabled={!ready}>{saving ? 'Kaydediliyor…' : 'İnceleme Kararını Kaydet'}</button>
            <button type="button" className="submission-secondary" disabled={busy || Boolean(unknown)} onClick={() => { setReviewDraft(null); setFieldError('') }}>Vazgeç</button></div>
        </form>}
      </article>}
    </>}
    {hasWriteRole && !canSubmit && <p>Bu göreve yalnızca sorumlu olarak atanan üye teslim gönderebilir.</p>}
    {canSubmit && <div className="submission-new">
      {task.status === 'todo' && <p>Teslim göndermek için önce görevi Devam Ediyor durumuna geçir.</p>}
      {task.status === 'in_review' && <p>Görev inceleme bekliyor. Yeni sürüm için inceleme sonucunu bekle.</p>}
      {task.status === 'approved' && <p>Görev onaylandı. Yeni bir teslim için proje sahibinin görevi yeniden açması gerekir.</p>}
      {blockedBy.length > 0 && <p className="submission-attention">Önce onaylanması gereken görevler: {blockedBy.map((item) => item.depends_on_task_title).join(', ')}.</p>}
      {!showSubmission ? <button type="button" disabled={!submitReady} onClick={() => { setReviewDraft(null); setFile(null); setShowSubmission(true); setFieldError(''); setSaveError('') }}>Yeni Teslim Hazırla</button>
        : <form className="submission-form" onSubmit={submit} noValidate>
          <h4>Yeni teslim sürümü</h4>
          <fieldset className="submission-method" disabled={!submitReady}><legend>Teslim biçimi</legend>
            <label><input type="radio" name="submission_method" value="text" checked={method === 'text'} onChange={() => { setMethod('text'); setFile(null); setFieldError('') }} />Metin veya bağlantı</label>
            <label><input type="radio" name="submission_method" value="file" checked={method === 'file'} onChange={() => { setMethod('file'); setFieldError('') }} />PDF veya Word dosyası</label>
          </fieldset>
          {method === 'text' ? <><p>Belgenin paylaşım bağlantısını, teslim metnini veya ikisini birlikte ekle.</p>
          <label htmlFor={`${prefix}-url`}>Teslim bağlantısı (isteğe bağlı)</label>
          <input id={`${prefix}-url`} name="submission_url" type="url" ref={urlInput} value={url} placeholder="https://" disabled={!submitReady}
            onChange={(event) => { setUrl(event.target.value); setFieldError('') }} /></> : <>
            <label htmlFor={`${prefix}-file`}>Teslim dosyası</label>
            <input id={`${prefix}-file`} name="submission_file" ref={fileInput} type="file" accept=".pdf,.doc,.docx" disabled={!submitReady}
              onChange={(event) => { setFile(event.target.files?.[0] ?? null); setFieldError('') }} />
            <p>PDF veya Word (.pdf, .doc, .docx) seç. {file && <span>Seçilen: {file.name} · {Math.max(1, Math.ceil(file.size / 1024))} KB</span>}</p>
          </>}
          <label htmlFor={`${prefix}-notes`}>Teslim metni ve açıklama</label>
          <textarea id={`${prefix}-notes`} name="submission_notes" ref={notesInput} rows={5} value={notes} disabled={!submitReady}
            onChange={(event) => { setNotes(event.target.value); setFieldError('') }} />
          {fieldError && <p className="form-error" role="alert">{fieldError}</p>}
          <div className="submission-actions"><button type="submit" disabled={!submitReady}>{saving ? 'Gönderiliyor…' : 'Teslimi Gönder'}</button>
            <button type="button" className="submission-secondary" disabled={busy || Boolean(unknown)} onClick={() => { setShowSubmission(false); setFieldError('') }}>Vazgeç</button></div>
        </form>}
    </div>}
  </section>
}
