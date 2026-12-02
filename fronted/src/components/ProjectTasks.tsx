import { useEffect, useId, useRef, useState } from 'react'
import { createTask, listTasks, TaskResultUnknownError } from '../services/taskService'
import type { ProjectMember } from '../types/project'
import type { Task, TaskDraft } from '../types/task'
import { taskPriorities, taskStatuses } from '../types/task'
import { priorityNames, statusNames } from '../utils/taskDraft'
import TaskDraftPanel from './TaskDraftPanel'
import TaskDetails from './TaskDetails'
import './ProjectTasks.css'

type Props = {
  userId: number
  projectId: number
  projectTitle: string
  members: ProjectMember[]
  onBack: () => void
  onBusyChange: (value: boolean) => void
}
type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; tasks: Task[] }
const noFilters = { status: '', assignee: '', priority: '' }

function statusName(value: string): string {
  return Object.hasOwn(statusNames, value) ? statusNames[value]! : value
}

function ProjectTasksEditor({ userId, projectId, projectTitle, members, onBack, onBusyChange }: Props) {
  const prefix = useId()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const [filters, setFilters] = useState(noFilters)
  const [knownStatuses, setKnownStatuses] = useState<string[]>([...taskStatuses])
  const [view, setView] = useState<'list' | 'kanban'>('list')
  const [showForm, setShowForm] = useState(false)
  const [taskTrail, setTaskTrail] = useState<number[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [unconfirmedSave, setUnconfirmedSave] = useState(false)
  const [message, setMessage] = useState('')
  const inProgress = useRef(false)
  const mounted = useRef(false)
  const membership = members.find((member) => member.user_id === userId)
  const canCreate = membership?.role === 'owner' || membership?.role === 'researcher'
  const visibleTasks = state.status === 'ready'
    ? state.tasks.filter((task) => !filters.priority || task.priority === filters.priority)
    : []

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; onBusyChange(false) }
  }, [onBusyChange])

  useEffect(() => {
    if (!membership) return
    const controller = new AbortController()
    let active = true
    setState({ status: 'loading' })
    listTasks(userId, projectId, {
      status: filters.status || undefined,
      assignee_id: filters.assignee ? Number(filters.assignee) : undefined,
    }, controller.signal)
      .then((tasks) => {
        if (!active) return
        setState({ status: 'ready', tasks })
        setUnconfirmedSave(false)
        setKnownStatuses((current) => [...new Set([...current, ...tasks.map((task) => task.status)])])
      })
      .catch((cause: unknown) => {
        if (active) setState({ status: 'error', message: cause instanceof Error ? cause.message : 'Görevler yüklenemedi.' })
      })
    return () => { active = false; controller.abort() }
  }, [userId, projectId, membership, filters.status, filters.assignee, reload])

  async function save(draft: TaskDraft) {
    if (inProgress.current || !canCreate || unconfirmedSave) return
    setSaveError('')
    if (draft.project_id !== projectId || !members.some((member) => member.user_id === draft.assignee_id)) {
      setSaveError('Sorumlu bu projeye ait değil. Görev bilgilerini yeniden kontrol et.'); return
    }
    if (draft.checklist.length) {
      setSaveError('Kontrol listesi bu adımda kaydedilemiyor.'); return
    }
    inProgress.current = true
    setIsSaving(true)
    onBusyChange(true)
    setMessage('')
    try {
      const saved = await createTask(userId, projectId, {
        title: draft.title, description: draft.description, expected_output: draft.expected_output,
        priority: draft.priority, due_date: draft.due_date, assignee_id: draft.assignee_id,
        parent_task_id: null,
      })
      if (!mounted.current) return
      setShowForm(false)
      setMessage(`“${saved.title}” görevi kaydedildi.`)
      setFilters(noFilters)
      setReload((value) => value + 1)
    } catch (cause) {
      if (mounted.current) {
        setSaveError(cause instanceof Error ? cause.message : 'Görev kaydedilemedi.')
        if (cause instanceof TaskResultUnknownError) {
          setUnconfirmedSave(true)
          setMessage('Son kaydın sonucunu görev listesinde kontrol et. Aynı görevi yeniden oluşturmadan önce mevcut görevleri incele.')
        }
      }
    } finally {
      inProgress.current = false
      if (mounted.current) { setIsSaving(false); onBusyChange(false) }
    }
  }

  function taskCard(task: Task) {
    const assignee = members.find((member) => member.user_id === task.assignee_id)
    const priorityLabel = taskPriorities.find((priority) => priority === task.priority)
    return (
      <article className="task-record" key={task.id} aria-labelledby={`${prefix}-task-${task.id}`}>
        <h3 id={`${prefix}-task-${task.id}`}>{task.title}</h3>
        <dl>
          <div><dt>Durum</dt><dd>{statusName(task.status)}</dd></div>
          <div><dt>Sorumlu</dt><dd>{task.assignee_name ?? assignee?.full_name ?? (task.assignee_id === null ? 'Atanmadı' : `Kullanıcı #${task.assignee_id}`)}</dd></div>
          <div><dt>Öncelik</dt><dd>{priorityLabel ? priorityNames[priorityLabel] : task.priority}</dd></div>
          <div><dt>Son tarih</dt><dd>{task.due_date ? task.due_date.split('-').reverse().join('.') : 'Belirtilmedi'}</dd></div>
          {task.parent_task_id !== null && <div><dt>Üst görev</dt><dd>#{task.parent_task_id}</dd></div>}
        </dl>
        {task.description && <p><strong>Açıklama:</strong> {task.description}</p>}
        {task.expected_output && <p><strong>Beklenen çıktı:</strong> {task.expected_output}</p>}
        <button type="button" disabled={isSaving} aria-label={`“${task.title}” görevinin ayrıntısını aç`}
          onClick={() => setTaskTrail([task.id])}>Görev Ayrıntısını Aç</button>
      </article>
    )
  }

  if (!membership) return (
    <section aria-label="Proje görevleri">
      <p className="form-message form-error" role="alert">Bu projenin görevlerine erişimin bulunmuyor.</p>
      <button type="button" onClick={onBack}>Proje Ayrıntılarına Dön</button>
    </section>
  )

  const selectedTask = taskTrail.at(-1)
  if (selectedTask !== undefined) return <TaskDetails userId={userId} projectId={projectId}
    projectTitle={projectTitle} taskId={selectedTask} members={members} onBusyChange={onBusyChange}
    backLabel={taskTrail.length > 1 ? 'Önceki Göreve Dön' : 'Görev Listesine Dön'}
    onOpenTask={(id) => setTaskTrail((current) => {
      const index = current.indexOf(id)
      return index < 0 ? [...current, id] : current.slice(0, index + 1)
    })}
    onBack={() => {
      if (taskTrail.length === 1) setReload((value) => value + 1)
      setTaskTrail((current) => current.slice(0, -1))
    }} />

  return (
    <section className="project-tasks" aria-labelledby={`${prefix}-heading`}>
      <h2 id={`${prefix}-heading`}>Proje Görevleri</h2>
      {message && <p className="form-message" role="status">{message}</p>}
      {showForm && canCreate ? (
        <TaskDraftPanel userId={userId} projectId={projectId} projectTitle={projectTitle} members={members}
          onSave={(draft) => { void save(draft) }} isSaving={isSaving} saveError={saveError} saveDisabled={unconfirmedSave}
          onClearSaveError={() => { if (!unconfirmedSave) setSaveError('') }}
          backLabel={unconfirmedSave ? 'Kaydı Kontrol Etmek İçin Görev Listesine Dön' : 'Görev Listesine Dön'}
          onBack={() => {
            if (!inProgress.current) { setShowForm(false); setSaveError(''); setReload((value) => value + 1) }
          }} />
      ) : (
        <>
          <p><strong>Proje:</strong> {projectTitle}</p>
          <div className="task-toolbar" role="group" aria-label="Görev işlemleri">
            {canCreate && <button type="button" disabled={state.status !== 'ready' || isSaving}
              onClick={() => { setMessage(''); setSaveError(''); setShowForm(true) }}>Yeni Görev</button>}
            <button type="button" disabled={state.status === 'loading' || isSaving}
              onClick={() => setReload((value) => value + 1)}>Görevleri Yenile</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>Liste</button>
            <button type="button" aria-pressed={view === 'kanban'} onClick={() => setView('kanban')}>Kanban</button>
          </div>
          <h3>Görevleri Filtrele</h3>
          <form className="task-filters" aria-label="Görev filtreleri" onSubmit={(event) => event.preventDefault()}>
            <label htmlFor={`${prefix}-status`}>Durum
              <select id={`${prefix}-status`} value={filters.status} disabled={isSaving}
                onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
                <option value="">Tüm durumlar</option>
                {knownStatuses.map((status) => <option key={status} value={status}>{statusName(status)}</option>)}
              </select>
            </label>
            <label htmlFor={`${prefix}-assignee`}>Sorumlu
              <select id={`${prefix}-assignee`} value={filters.assignee} disabled={isSaving}
                onChange={(event) => setFilters((current) => ({ ...current, assignee: event.target.value }))}>
                <option value="">Tüm sorumlular</option>
                {members.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name}</option>)}
              </select>
            </label>
            <label htmlFor={`${prefix}-priority`}>Öncelik
              <select id={`${prefix}-priority`} value={filters.priority} disabled={isSaving}
                onChange={(event) => setFilters((current) => ({ ...current, priority: event.target.value }))}>
                <option value="">Tüm öncelikler</option>
                {taskPriorities.map((priority) => <option key={priority} value={priority}>{priorityNames[priority]}</option>)}
              </select>
            </label>
            <button type="button" disabled={isSaving} onClick={() => setFilters(noFilters)}>Filtreleri Temizle</button>
          </form>
          {state.status === 'loading' && <p role="status">Görevler yükleniyor…</p>}
          {state.status === 'error' && <div>
            <p className="form-message form-error" role="alert">{state.message}</p>
            <button type="button" onClick={() => setReload((value) => value + 1)}>Yeniden Dene</button>
          </div>}
          {state.status === 'ready' && <>
            <p role="status">Gösterilen görev: {visibleTasks.length}</p>
            {visibleTasks.length === 0 ? <p>Bu seçime uygun görev bulunmuyor.</p> : view === 'list' ? (
              <div className="task-records" aria-label="Görev listesi">{visibleTasks.map(taskCard)}</div>
            ) : (
              <div className="task-board" aria-label="Görev Kanban panosu">
                {[...new Set(visibleTasks.map((task) => task.status))].map((status) => (
                  <section className="task-column" key={status} aria-label={`${statusName(status)} görevleri`}>
                    <h3>{statusName(status)} ({visibleTasks.filter((task) => task.status === status).length})</h3>
                    {visibleTasks.filter((task) => task.status === status).map(taskCard)}
                  </section>
                ))}
              </div>
            )}
          </>}
          <nav className="projects-nav" aria-label="Görev listesinden dönüş">
            <button type="button" disabled={isSaving} onClick={onBack}>Proje Ayrıntılarına Dön</button>
          </nav>
        </>
      )}
    </section>
  )
}

export default function ProjectTasks(props: Props) {
  return <ProjectTasksEditor key={`${props.userId}:${props.projectId}`} {...props} />
}
