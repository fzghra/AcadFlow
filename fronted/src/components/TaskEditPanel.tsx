import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ProjectMember } from '../types/project'
import type { Task, TaskUpdateInput } from '../types/task'
import { taskPriorities } from '../types/task'
import { isTaskDate, priorityNames } from '../utils/taskDraft'
import './TaskEditPanel.css'

type Values = { title: string; assignee_id: string; priority: string; due_date: string; description: string; expected_output: string }
type Props = {
  userId: number; task: Task; members: ProjectMember[]; isSaving: boolean; saveDisabled: boolean; saveError: string
  onSave: (input: TaskUpdateInput) => void; onBack: () => void; onClearError: () => void
}

function Editor({ userId, task, members, isSaving, saveDisabled, saveError, onSave, onBack, onClearError }: Props) {
  const prefix = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const [original] = useState(task)
  const [values, setValues] = useState<Values>(() => ({
    title: task.title, assignee_id: task.assignee_id === null ? '' : String(task.assignee_id),
    priority: task.priority, due_date: task.due_date ?? '', description: task.description ?? '', expected_output: task.expected_output ?? '',
  }))
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({})
  const [message, setMessage] = useState('')
  const role = members.find((member) => member.user_id === userId)?.role
  const canEdit = role === 'owner' || role === 'researcher'
  useEffect(() => { heading.current?.focus() }, [])

  function update(field: keyof Values, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined })); setMessage(''); onClearError()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit || isSaving || saveDisabled) return
    const nextErrors: Partial<Record<keyof Values, string>> = {}
    const priority = taskPriorities.find((item) => item === values.priority)
    if (!values.title.trim()) nextErrors.title = 'Görev başlığını gir.'
    if (!priority) nextErrors.priority = 'Geçerli bir öncelik seç.'
    if (values.due_date && !isTaskDate(values.due_date)) nextErrors.due_date = 'Geçerli bir son tarih gir.'
    const oldAssignee = original.assignee_id === null ? '' : String(original.assignee_id)
    if (values.assignee_id !== oldAssignee && values.assignee_id &&
        !members.some((member) => String(member.user_id) === values.assignee_id)) nextErrors.assignee_id = 'Bu projenin üyelerinden bir sorumlu seç.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length || !priority) {
      const first = Object.keys(nextErrors)[0]
      const control = first ? event.currentTarget.elements.namedItem(first) : null
      if (control instanceof HTMLElement) control.focus()
      return
    }
    const input: TaskUpdateInput = {}
    if (values.title.trim() !== original.title.trim()) input.title = values.title.trim()
    if (priority !== original.priority) input.priority = priority
    if (values.assignee_id !== oldAssignee) input.assignee_id = values.assignee_id ? Number(values.assignee_id) : null
    if (values.due_date !== (original.due_date ?? '')) input.due_date = values.due_date || null
    if (values.description.trim() !== (original.description ?? '').trim()) input.description = values.description.trim() || null
    if (values.expected_output.trim() !== (original.expected_output ?? '').trim()) input.expected_output = values.expected_output.trim() || null
    if (!Object.keys(input).length) { setMessage('Kaydedilecek bir değişiklik bulunmuyor.'); return }
    setMessage(''); onSave(input)
  }

  function control(field: keyof Values) {
    return { id: `${prefix}-${field}`, name: field, value: values[field], disabled: isSaving,
      'aria-invalid': Boolean(errors[field]), 'aria-describedby': errors[field] ? `${prefix}-${field}-error` : undefined }
  }
  const error = (field: keyof Values) => errors[field] ? <p id={`${prefix}-${field}-error`} className="form-error" role="alert">{errors[field]}</p> : null
  if (!canEdit) return <section><p role="alert">Bu görevi düzenleme yetkin bulunmuyor.</p><button type="button" disabled={isSaving} onClick={onBack}>Görev Ayrıntısına Dön</button></section>

  return <section className="task-edit" aria-labelledby={`${prefix}-heading`}>
    <h2 id={`${prefix}-heading`} tabIndex={-1} ref={heading}>Görev Bilgilerini Düzenle</h2>
    <form className="task-edit-form" onSubmit={submit} noValidate>
      <div><label htmlFor={`${prefix}-title`}>Görev başlığı (zorunlu)</label>
        <input {...control('title')} required onChange={(event) => update('title', event.target.value)} />{error('title')}</div>
      <div><label htmlFor={`${prefix}-assignee_id`}>Sorumlu</label>
        <select {...control('assignee_id')} onChange={(event) => update('assignee_id', event.target.value)}>
          <option value="">Atanmadı</option>
          {original.assignee_id !== null && !members.some((member) => member.user_id === original.assignee_id) &&
            <option value={original.assignee_id} disabled>{original.assignee_name ?? `Kullanıcı #${original.assignee_id}`} — artık proje üyesi değil</option>}
          {members.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name} — {member.email}</option>)}
        </select>{error('assignee_id')}</div>
      <div className="task-edit-columns">
        <div><label htmlFor={`${prefix}-priority`}>Öncelik</label>
          <select {...control('priority')} onChange={(event) => update('priority', event.target.value)}>
            {taskPriorities.map((priority) => <option key={priority} value={priority}>{priorityNames[priority]}</option>)}
          </select>{error('priority')}</div>
        <div><label htmlFor={`${prefix}-due_date`}>Son tarih</label>
          <input {...control('due_date')} type="date" onChange={(event) => update('due_date', event.target.value)} />{error('due_date')}</div>
      </div>
      <div><label htmlFor={`${prefix}-description`}>Açıklama</label>
        <textarea {...control('description')} rows={3} onChange={(event) => update('description', event.target.value)} /></div>
      <div><label htmlFor={`${prefix}-expected_output`}>Beklenen çıktı</label>
        <textarea {...control('expected_output')} rows={3} onChange={(event) => update('expected_output', event.target.value)} /></div>
      {message && <p role="status">{message}</p>}
      {saveError && <p className="form-error" role="alert">{saveError}</p>}
      <button type="submit" disabled={isSaving || saveDisabled}>{isSaving ? 'Kaydediliyor…' : 'Değişiklikleri Kaydet'}</button>
      <button type="button" disabled={isSaving} onClick={onBack}>Görev Ayrıntısına Dön</button>
    </form>
  </section>
}

export default function TaskEditPanel(props: Props) {
  return <Editor key={`${props.userId}:${props.task.id}`} {...props} />
}
