import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ProjectMember } from '../types/project'
import type { TaskDraft, TaskFormErrors, TaskFormValues } from '../types/task'
import { taskPriorities } from '../types/task'
import { emptyTaskForm, prepareTaskDraft, priorityNames } from '../utils/taskDraft'
import './TaskDraftPanel.css'

type Props = {
  userId: number
  projectId: number
  projectTitle: string
  members: ProjectMember[]
  onBack: () => void
  onSave?: (draft: TaskDraft) => void
  isSaving?: boolean
  saveDisabled?: boolean
  saveError?: string
  onClearSaveError?: () => void
  backLabel?: string
  parentTask?: { id: number; title: string }
}

function TaskDraftEditor({ userId, projectId, projectTitle, members, onBack,
  onSave, isSaving = false, saveDisabled = false, saveError = '', onClearSaveError,
  backLabel = 'Proje Ayrıntılarına Dön', parentTask }: Props) {
  const prefix = useId()
  const [values, setValues] = useState<TaskFormValues>(emptyTaskForm)
  const [errors, setErrors] = useState<TaskFormErrors>({})
  const [preview, setPreview] = useState<TaskDraft | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const canManage = members.some((member) => member.user_id === userId &&
    (member.role === 'owner' || member.role === 'researcher'))

  useEffect(() => { heading.current?.focus() }, [preview])

  function update(field: keyof TaskFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    onClearSaveError?.()
  }

  function showPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || isSaving) return
    const result = prepareTaskDraft(values, projectId, members)
    if (!result.ok) {
      setErrors(result.errors)
      const firstField = Object.keys(result.errors)[0]
      if (firstField) {
        const control = event.currentTarget.elements.namedItem(firstField)
        if (control instanceof HTMLElement) control.focus()
      }
      return
    }
    setErrors({})
    setPreview(result.draft)
  }

  function fieldError(field: keyof TaskFormValues) {
    return errors[field]
      ? <span className="task-draft-error" id={`${prefix}-${field}-error`}>{errors[field]}</span>
      : null
  }

  function inputProps(field: keyof TaskFormValues) {
    return {
      id: `${prefix}-${field}`,
      name: field,
      value: values[field],
      disabled: isSaving,
      'aria-invalid': Boolean(errors[field]),
      'aria-describedby': errors[field] ? `${prefix}-${field}-error` : undefined,
    }
  }

  if (!canManage) {
    return (
      <section aria-label="Görev taslağı">
        <p className="form-message form-error" role="alert">Görev oluşturmak için proje sahibi veya araştırmacı olmalısın.</p>
        <button type="button" disabled={isSaving} onClick={onBack}>{backLabel}</button>
      </section>
    )
  }

  const assignee = preview ? members.find((member) => member.user_id === preview.assignee_id) : undefined

  return (
    <section className="task-draft" aria-labelledby={`${prefix}-heading`}>
      <h2 id={`${prefix}-heading`} ref={heading} tabIndex={-1}>{parentTask ? 'Yeni Alt Görev' : onSave ? 'Yeni Görev' : 'Görev Taslağı'}</h2>
      <p><strong>Proje:</strong> {projectTitle}</p>
      {parentTask && <p><strong>Ana görev:</strong> {parentTask.title}</p>}
      <p className="task-draft-note" role="status">
        {preview
          ? 'Önizleme: Bu görev henüz kaydedilmedi.'
          : 'Görev bilgilerini hazırlayıp önizleyebilirsin. Taslak bu ekrandan ayrıldığında silinir.'}
      </p>

      {preview ? (
        <>
          <article className="project-preview" aria-label="Görev önizlemesi">
            <h3>{preview.title}</h3>
            {assignee ? (
              <p><strong>Sorumlu:</strong> {assignee.full_name} ({assignee.email})</p>
            ) : (
              <p className="form-message form-error" role="alert">
                Seçilen sorumlu artık bu projenin üyesi değil. Görev bilgilerini düzenle.
              </p>
            )}
            <p><strong>Öncelik:</strong> {priorityNames[preview.priority]}</p>
            <p><strong>Son tarih:</strong> {preview.due_date.split('-').reverse().join('.')}</p>
            <p><strong>Başlangıç durumu:</strong> {onSave ? 'Yapılacak' : 'Atandı'}</p>
            {preview.description && <p><strong>Açıklama:</strong> {preview.description}</p>}
            <p><strong>Beklenen çıktı:</strong> {preview.expected_output}</p>
            {preview.checklist.length > 0 && (
              <section aria-label="Planlanan kontrol listesi">
                <h4>Kontrol Listesi</h4>
                <ol>{preview.checklist.map((item, index) => <li key={index}>{item}</li>)}</ol>
              </section>
            )}
          </article>
          {saveError && <p className="form-message form-error" role="alert">{saveError}</p>}
          {onSave && preview.checklist.length > 0 && (
            <p className="form-message form-error" role="alert">
              Kontrol listesi bu adımda kaydedilemiyor. Kaydetmeden önce görev bilgilerini düzenle.
            </p>
          )}
          <nav className="task-draft-actions" aria-label="Görev önizleme işlemleri">
            {onSave && (
              <button type="button" disabled={isSaving || saveDisabled || !assignee || preview.checklist.length > 0}
                onClick={() => onSave(preview)}>{isSaving ? 'Kaydediliyor…' : parentTask ? 'Alt Görevi Kaydet' : 'Görevi Kaydet'}</button>
            )}
            <button type="button" disabled={isSaving} onClick={() => {
              setPreview(null); onClearSaveError?.()
            }}>Görev Bilgilerini Düzenle</button>
            <button type="button" disabled={isSaving} onClick={() => {
              setPreview(null)
              setValues(emptyTaskForm())
              setErrors({})
              onClearSaveError?.()
            }}>Yeni Taslak Hazırla</button>
          </nav>
        </>
      ) : (
        <form className="task-draft-form" onSubmit={showPreview} noValidate>
          {Object.values(errors).some(Boolean) && (
            <p className="form-message form-error" role="alert">İşaretli alanları kontrol et.</p>
          )}
          <div className="task-draft-field">
            <label htmlFor={`${prefix}-title`}>Görev başlığı (zorunlu)</label>
            <input {...inputProps('title')} required onChange={(event) => update('title', event.target.value)} />
            {fieldError('title')}
          </div>
          <div className="task-draft-field">
            <label htmlFor={`${prefix}-assignee_id`}>Sorumlu (zorunlu)</label>
            <select {...inputProps('assignee_id')} required onChange={(event) => update('assignee_id', event.target.value)}>
              <option value="">Proje üyesi seç</option>
              {members.map((member) => (
                <option key={member.user_id} value={member.user_id}>{member.full_name} — {member.email}</option>
              ))}
            </select>
            {fieldError('assignee_id')}
          </div>
          <div className="task-draft-columns">
            <div className="task-draft-field">
              <label htmlFor={`${prefix}-priority`}>Öncelik</label>
              <select {...inputProps('priority')} onChange={(event) => update('priority', event.target.value)}>
                {taskPriorities.map((priority) => <option key={priority} value={priority}>{priorityNames[priority]}</option>)}
              </select>
              {fieldError('priority')}
            </div>
            <div className="task-draft-field">
              <label htmlFor={`${prefix}-due_date`}>Son tarih (zorunlu)</label>
              <input {...inputProps('due_date')} type="date" required onChange={(event) => update('due_date', event.target.value)} />
              {fieldError('due_date')}
            </div>
          </div>
          <div className="task-draft-field">
            <label htmlFor={`${prefix}-description`}>Açıklama</label>
            <textarea {...inputProps('description')} rows={3} onChange={(event) => update('description', event.target.value)} />
          </div>
          <div className="task-draft-field">
            <label htmlFor={`${prefix}-expected_output`}>Beklenen çıktı (zorunlu)</label>
            <textarea {...inputProps('expected_output')} rows={3} required onChange={(event) => update('expected_output', event.target.value)} />
            {fieldError('expected_output')}
          </div>
          {!onSave && <div className="task-draft-field">
            <label htmlFor={`${prefix}-checklist_text`}>Kontrol listesi</label>
            <p className="task-draft-help" id={`${prefix}-checklist-help`}>Her satıra bir yapılacak iş yazabilirsin.</p>
            <textarea {...inputProps('checklist_text')} aria-describedby={`${prefix}-checklist-help`} rows={4} onChange={(event) => update('checklist_text', event.target.value)} />
          </div>}
          <button type="submit" disabled={isSaving}>{parentTask ? 'Alt Görevi Önizle' : 'Görevi Önizle'}</button>
        </form>
      )}

      <nav className="projects-nav" aria-label="Görev taslağından dönüş">
        <button type="button" disabled={isSaving} onClick={onBack}>{backLabel}</button>
      </nav>
    </section>
  )
}

export default function TaskDraftPanel(props: Props) {
  // Aynı bileşen başka proje veya hesap için kullanılırsa önceki taslak taşınmaz.
  return <TaskDraftEditor key={`${props.userId}:${props.projectId}:${props.parentTask?.id ?? 'root'}`} {...props} />
}
