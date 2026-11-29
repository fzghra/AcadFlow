import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { addChecklistItem, addTaskComment, createTask, getTaskDetail, TaskApiError, TaskResultUnknownError, updateChecklistItem } from '../services/taskService'
import type { ProjectMember } from '../types/project'
import type { ChecklistItem, TaskDetail, TaskDraft } from '../types/task'
import { taskPriorities } from '../types/task'
import { priorityNames, statusNames } from '../utils/taskDraft'
import TaskDraftPanel from './TaskDraftPanel'
import './TaskDetails.css'

type Props = {
  userId: number
  projectId: number
  projectTitle: string
  taskId: number
  members: ProjectMember[]
  onBack: () => void
  backLabel: string
  onOpenTask: (id: number) => void
  onBusyChange: (busy: boolean) => void
}
type Operation = 'subtask' | 'add' | 'toggle' | 'edit' | 'comment'
const statusName = (value: string) => Object.hasOwn(statusNames, value) ? statusNames[value]! : value
const priorityName = (value: string) => {
  const priority = taskPriorities.find((item) => item === value)
  return priority ? priorityNames[priority] : value
}
const dateName = (value: string | null) => value ? value.split('-').reverse().join('.') : 'Belirtilmedi'
const commentDate = (value: string) => new Date(value).toLocaleString('tr-TR', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  timeZone: 'Europe/Istanbul',
})

function TaskDetailsEditor({ userId, projectId, projectTitle, taskId, members, onBack, backLabel, onOpenTask, onBusyChange }: Props) {
  const prefix = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const addInput = useRef<HTMLInputElement>(null)
  const editInput = useRef<HTMLInputElement>(null)
  const commentInput = useRef<HTMLTextAreaElement>(null)
  const mounted = useRef(false)
  const inFlight = useRef(false)
  const [task, setTask] = useState<TaskDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [operation, setOperation] = useState<Operation | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [needsReload, setNeedsReload] = useState(false)
  const [showSubtaskForm, setShowSubtaskForm] = useState(false)
  const [unconfirmedSubtask, setUnconfirmedSubtask] = useState(false)
  const [content, setContent] = useState('')
  const [contentError, setContentError] = useState('')
  const [editing, setEditing] = useState<{ id: number; content: string } | null>(null)
  const [editError, setEditError] = useState('')
  const [commentContent, setCommentContent] = useState('')
  const [commentError, setCommentError] = useState('')
  const [commentSaveError, setCommentSaveError] = useState('')
  const [unconfirmedComment, setUnconfirmedComment] = useState(false)
  const membership = members.find((member) => member.user_id === userId)
  const canEdit = membership?.role === 'owner' || membership?.role === 'researcher'
  const busy = operation !== null
  const ready = !busy && !loading && !needsReload && !loadError
  const canWrite = canEdit && ready
  // Yorum adresi tüm proje üyelerine açık; görev düzenleme yetkisi ayrı kalır.
  const canComment = Boolean(membership) && ready && !unconfirmedComment

  useEffect(() => {
    mounted.current = true
    heading.current?.focus()
    return () => { mounted.current = false; onBusyChange(false) }
  }, [onBusyChange])

  useEffect(() => {
    if (!membership) { setLoading(false); return }
    const controller = new AbortController()
    let active = true
    setLoading(true); setLoadError('')
    getTaskDetail(userId, projectId, taskId, controller.signal)
      .then((value) => {
        if (!active) return
        setTask(value); setNeedsReload(false); setError(''); setCommentSaveError('')
      })
      .catch((cause: unknown) => {
        if (!active) return
        if (cause instanceof TaskApiError && [401, 403, 404].includes(cause.status)) setTask(null)
        setLoadError(cause instanceof Error ? cause.message : 'Görev ayrıntısı yüklenemedi.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false; controller.abort() }
  }, [userId, projectId, taskId, membership, reload])

  async function mutate<T,>(kind: Operation, action: () => Promise<T>, confirmed: (result: T) => void) {
    if (inFlight.current || !(kind === 'comment' ? canComment : canWrite)) return
    inFlight.current = true
    setOperation(kind); setError(''); setNotice(''); onBusyChange(true)
    if (kind === 'comment') setCommentSaveError('')
    try {
      const result = await action()
      if (mounted.current) confirmed(result)
    } catch (cause) {
      if (!mounted.current) return
      const message = cause instanceof TaskResultUnknownError ? new TaskResultUnknownError(true).message
        : cause instanceof Error ? cause.message : 'İşlem tamamlanamadı.'
      if (cause instanceof TaskResultUnknownError) {
        setNeedsReload(true)
        if (kind === 'subtask') setUnconfirmedSubtask(true)
        if (kind === 'comment') setUnconfirmedComment(true)
      }
      if (kind === 'comment') setCommentSaveError(message)
      else setError(message)
    } finally {
      inFlight.current = false
      if (mounted.current) { setOperation(null); onBusyChange(false) }
    }
  }

  async function saveSubtask(draft: TaskDraft) {
    if (!task || !canWrite || unconfirmedSubtask) return
    if (draft.project_id !== projectId || !members.some((member) => member.user_id === draft.assignee_id) || draft.checklist.length) {
      setError('Alt görev bilgilerini ve proje üyesini kontrol et.'); return
    }
    await mutate('subtask', () => createTask(userId, projectId, {
      title: draft.title, description: draft.description, expected_output: draft.expected_output,
      priority: draft.priority, due_date: draft.due_date, assignee_id: draft.assignee_id,
      parent_task_id: taskId,
    }), (saved) => {
      setTask((current) => current ? { ...current, subtasks: [...current.subtasks, saved] } : current)
      setShowSubtaskForm(false)
      setNotice(`“${saved.title}” alt görevi kaydedildi.`)
      heading.current?.focus()
    })
  }

  function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canWrite) return
    if (!content.trim()) { setContentError('Kontrol listesi maddesini yaz.'); addInput.current?.focus(); return }
    void mutate('add', () => addChecklistItem(userId, taskId, content), (item) => {
      setTask((current) => current ? { ...current, checklist_items: [...current.checklist_items, item] } : current)
      setContent(''); setContentError(''); setNotice('Kontrol listesi maddesi eklendi.')
    })
  }

  function replaceItem(item: ChecklistItem) {
    setTask((current) => current ? {
      ...current, checklist_items: current.checklist_items.map((existing) => existing.id === item.id ? item : existing),
    } : current)
  }

  function editItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || !canWrite) return
    if (!editing.content.trim()) { setEditError('Kontrol listesi maddesini yaz.'); editInput.current?.focus(); return }
    void mutate('edit', () => updateChecklistItem(userId, taskId, editing.id, { content: editing.content }), (item) => {
      replaceItem(item); setEditing(null); setEditError(''); setNotice('Madde metni güncellendi.')
    })
  }

  function sendComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canComment) return
    if (!commentContent.trim()) { setCommentError('Yorumunu yaz.'); commentInput.current?.focus(); return }
    void mutate('comment', () => addTaskComment(userId, taskId, commentContent), (saved) => {
      setTask((current) => current ? {
        ...current, comments: [...current.comments.filter((comment) => comment.id !== saved.id), saved],
      } : current)
      setCommentContent(''); setCommentError(''); setCommentSaveError(''); setNotice('Yorum eklendi.')
      commentInput.current?.focus()
    })
  }

  const completed = task?.checklist_items.filter((item) => item.is_completed).length ?? 0
  const total = task?.checklist_items.length ?? 0
  const assignee = task ? members.find((member) => member.user_id === task.assignee_id) : undefined

  if (!membership) return <section className="project-tasks">
    <p role="alert">Bu projenin görevlerine erişimin bulunmuyor.</p>
    <button type="button" onClick={onBack}>{backLabel}</button>
  </section>

  return <section className="project-tasks task-details" aria-labelledby={`${prefix}-heading`}>
    <h2 id={`${prefix}-heading`} tabIndex={-1} ref={heading}>Görev Ayrıntısı</h2>
    <p><strong>Proje:</strong> {projectTitle}</p>
    <div className="task-detail-toolbar">
      <button type="button" disabled={busy || loading} onClick={() => setReload((value) => value + 1)}>
        Görev Bilgilerini Yenile
      </button>
    </div>
    {notice && <p className="form-message" role="status">{notice}</p>}
    {loading && <p role="status">Görev ayrıntısı yükleniyor…</p>}
    {loadError && <p className="form-message form-error" role="alert">{loadError}</p>}
    {error && !showSubtaskForm && <p className="form-message form-error" role="alert">{error}</p>}
    {task && (showSubtaskForm && canEdit ? (
      <TaskDraftPanel userId={userId} projectId={projectId} projectTitle={projectTitle} members={members}
        parentTask={{ id: task.id, title: task.title }} onSave={(draft) => { void saveSubtask(draft) }}
        isSaving={busy} saveDisabled={!canWrite || unconfirmedSubtask}
        saveError={error || (unconfirmedSubtask ? 'Son kayıt denemesinin sonucu belirsiz. Görev Ayrıntısına Dön düğmesiyle alt görevleri kontrol et.' : '')}
        onClearSaveError={() => { if (!needsReload) setError('') }}
        backLabel="Görev Ayrıntısına Dön" onBack={() => {
          if (!inFlight.current) { setShowSubtaskForm(false); setUnconfirmedSubtask(false); if (!needsReload) setError(''); heading.current?.focus() }
        }} />
    ) : <>
      <article className="task-record task-detail-summary" aria-label="Görev bilgileri">
        <h3>{task.title}</h3>
        <dl>
          <div><dt>Durum</dt><dd>{statusName(task.status)}</dd></div>
          <div><dt>Sorumlu</dt><dd>{task.assignee_name ?? assignee?.full_name ?? (task.assignee_id === null ? 'Atanmadı' : `Kullanıcı #${task.assignee_id}`)}</dd></div>
          <div><dt>Öncelik</dt><dd>{priorityName(task.priority)}</dd></div>
          <div><dt>Son tarih</dt><dd>{dateName(task.due_date)}</dd></div>
        </dl>
        {task.description && <p><strong>Açıklama:</strong> {task.description}</p>}
        {task.expected_output && <p><strong>Beklenen çıktı:</strong> {task.expected_output}</p>}
        {task.parent_task_id !== null && <button type="button" disabled={busy || loading}
          onClick={() => onOpenTask(task.parent_task_id!)}>Ana Görevi Aç</button>}
      </article>

      <section className="task-detail-section" aria-labelledby={`${prefix}-subtasks`}>
        <h3 id={`${prefix}-subtasks`}>Alt Görevler ({task.subtasks.length})</h3>
        {canEdit && <button type="button" disabled={!canWrite}
          onClick={() => { setShowSubtaskForm(true); setUnconfirmedSubtask(false); setError(''); setNotice('') }}>Alt Görev Ekle</button>}
        {task.subtasks.length === 0 ? <p>Henüz alt görev bulunmuyor.</p> : <ul className="task-subtasks">
          {task.subtasks.map((subtask) => <li key={subtask.id}>
            <div><strong>{subtask.title}</strong><p>{statusName(subtask.status)} · {priorityName(subtask.priority)}</p></div>
            <button type="button" disabled={busy || loading} aria-label={`“${subtask.title}” alt görevinin ayrıntısını aç`}
              onClick={() => onOpenTask(subtask.id)}>Ayrıntıyı Aç</button>
          </li>)}
        </ul>}
      </section>

      <section className="task-detail-section" aria-labelledby={`${prefix}-checklist`}>
        <h3 id={`${prefix}-checklist`}>Kontrol Listesi</h3>
        <p role="status">Tamamlanan madde: {completed} / {total}</p>
        <progress value={completed} max={Math.max(1, total)} aria-label="Kontrol listesi ilerlemesi" />
        {task.checklist_items.length === 0 ? <p>Henüz kontrol listesi maddesi bulunmuyor.</p> : <ul className="task-checklist">
          {task.checklist_items.map((item) => <li key={item.id}>
            {editing?.id === item.id && canEdit ? <form className="checklist-form" onSubmit={editItem} noValidate>
              <label htmlFor={`${prefix}-edit`}>Madde metni</label>
              <input id={`${prefix}-edit`} ref={editInput} name="checklist_edit" value={editing.content} disabled={busy}
                aria-invalid={Boolean(editError)} aria-describedby={editError ? `${prefix}-edit-error` : undefined}
                onChange={(event) => { setEditing({ id: item.id, content: event.target.value }); setEditError('') }} />
              {editError && <p id={`${prefix}-edit-error`} className="form-error" role="alert">{editError}</p>}
              <div className="task-detail-toolbar">
                <button type="submit" disabled={!canWrite}>{operation === 'edit' ? 'Kaydediliyor…' : 'Maddeyi Kaydet'}</button>
                <button type="button" disabled={busy} onClick={() => { setEditing(null); setEditError('') }}>Vazgeç</button>
              </div>
            </form> : <>
              <label className="checklist-toggle">
                <input type="checkbox" checked={item.is_completed} disabled={!canWrite}
                  onChange={(event) => {
                    const checked = event.target.checked
                    void mutate('toggle', () => updateChecklistItem(userId, taskId, item.id, { is_completed: checked }), (saved) => {
                      replaceItem(saved)
                      setNotice(saved.is_completed ? 'Madde tamamlandı olarak işaretlendi.' : 'Madde yeniden açıldı.')
                    })
                  }} />
                <span className={item.is_completed ? 'checklist-completed' : undefined}>{item.content}</span>
              </label>
              {canEdit && <button type="button" disabled={!canWrite} aria-label={`“${item.content}” maddesinin metnini düzenle`}
                onClick={() => { setEditing({ id: item.id, content: item.content }); setEditError(''); setError('') }}>Metni Düzenle</button>}
            </>}
          </li>)}
        </ul>}
        {canEdit && <form className="checklist-form" onSubmit={addItem} noValidate>
          <label htmlFor={`${prefix}-content`}>Yeni kontrol listesi maddesi</label>
          <input id={`${prefix}-content`} ref={addInput} name="checklist_content" value={content} disabled={busy}
            aria-invalid={Boolean(contentError)} aria-describedby={contentError ? `${prefix}-content-error` : undefined}
            onChange={(event) => { setContent(event.target.value); setContentError('') }} />
          {contentError && <p id={`${prefix}-content-error`} className="form-error" role="alert">{contentError}</p>}
          <button type="submit" disabled={!canWrite}>{operation === 'add' ? 'Ekleniyor…' : 'Madde Ekle'}</button>
        </form>}
        {operation === 'toggle' && <p role="status">Madde güncelleniyor…</p>}
      </section>

      <section className="task-detail-section" aria-labelledby={`${prefix}-comments`}>
        <h3 id={`${prefix}-comments`}>Yorumlar ({task.comments.length})</h3>
        {task.comments.length === 0 ? <p>Henüz yorum bulunmuyor.</p> : <ol className="task-comments">
          {task.comments.map((comment) => <li key={comment.id}>
            <article>
              <header>
                <strong>{comment.author_name.trim() || `Kullanıcı #${comment.user_id}`}</strong>
                <time dateTime={comment.created_at}>{commentDate(comment.created_at)}</time>
              </header>
              <p>{comment.content}</p>
            </article>
          </li>)}
        </ol>}
        <form className="task-comment-form" onSubmit={sendComment} noValidate>
          <label htmlFor={`${prefix}-comment`}>Yeni yorum</label>
          <textarea id={`${prefix}-comment`} ref={commentInput} name="comment_content" rows={4}
            value={commentContent} disabled={busy || unconfirmedComment}
            aria-invalid={Boolean(commentError)} aria-describedby={commentError ? `${prefix}-comment-error` : undefined}
            onChange={(event) => { setCommentContent(event.target.value); setCommentError(''); setCommentSaveError('') }} />
          {commentError && <p id={`${prefix}-comment-error`} className="form-error" role="alert">{commentError}</p>}
          {commentSaveError && <p className="form-message form-error" role="alert">{commentSaveError}</p>}
          {unconfirmedComment && <p className="form-message" role="status">
            {needsReload || loadError
              ? 'Son gönderimin sonucu doğrulanamadı. Görev Bilgilerini Yenile ile yorumları kontrol et.'
              : 'Yorumlar yeniden yüklendi. Son yorumunu listede kontrol ettikten sonra Yeni Yorum Yaz ile devam edebilirsin.'}
          </p>}
          <button type="submit" disabled={!canComment}>{operation === 'comment' ? 'Gönderiliyor…' : 'Yorum Ekle'}</button>
          {unconfirmedComment && <button type="button" disabled={!ready}
            onClick={() => {
              setUnconfirmedComment(false); setCommentContent(''); setCommentError(''); setCommentSaveError(''); setError('')
              requestAnimationFrame(() => commentInput.current?.focus())
            }}>Yeni Yorum Yaz</button>}
        </form>
      </section>
    </>)}
    {!showSubtaskForm && <nav className="projects-nav" aria-label="Görev ayrıntısından dönüş">
      <button type="button" disabled={busy} onClick={onBack}>{backLabel}</button>
    </nav>}
  </section>
}

export default function TaskDetails(props: Props) {
  return <TaskDetailsEditor key={`${props.userId}:${props.projectId}:${props.taskId}`} {...props} />
}
