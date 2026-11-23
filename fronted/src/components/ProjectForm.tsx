import { useState } from 'react'
import type { ProjectInput } from '../types/project'

type ProjectFormProps = {
  initialData: ProjectInput | null
  onPreview: (project: ProjectInput) => void
  onCancel: () => void
}

function ProjectForm({ initialData, onPreview, onCancel }: ProjectFormProps) {
  const [error, setError] = useState('')

  return (
    <form
      className="project-form"
      onChange={() => setError('')}
      onSubmit={(event) => {
        event.preventDefault()

        const formData = new FormData(event.currentTarget)
        const project: ProjectInput = {
          title: String(formData.get('title') ?? '').trim(),
          project_type: String(formData.get('project_type') ?? '').trim(),
          description: String(formData.get('description') ?? '').trim(),
          objectives: String(formData.get('objectives') ?? '').trim(),
          start_date: String(formData.get('start_date') ?? ''),
          end_date: String(formData.get('end_date') ?? ''),
        }

        if (!project.title || !project.project_type) {
          setError('Proje başlığı ve türü boş bırakılamaz.')
          return
        }

        if (!project.start_date || !project.end_date) {
          setError('Başlangıç ve bitiş tarihlerini gir.')
          return
        }

        if (project.end_date < project.start_date) {
          setError('Bitiş tarihi başlangıç tarihinden önce olamaz.')
          return
        }

        setError('')
        onPreview(project)
      }}
    >
      <h2>Proje bilgileri</h2>

      <label htmlFor="project-title">Proje başlığı</label>
      <input
        id="project-title"
        name="title"
        type="text"
        defaultValue={initialData?.title ?? ''}
        required
      />

      <label htmlFor="project-type">Proje türü</label>
      <input
        id="project-type"
        name="project_type"
        type="text"
        placeholder="Örneğin BAP, TÜBİTAK veya tez"
        defaultValue={initialData?.project_type ?? ''}
        required
      />

      <label htmlFor="project-description">Açıklama — isteğe bağlı</label>
      <textarea
        id="project-description"
        name="description"
        defaultValue={initialData?.description ?? ''}
      />

      <label htmlFor="project-objectives">Hedefler — isteğe bağlı</label>
      <textarea
        id="project-objectives"
        name="objectives"
        defaultValue={initialData?.objectives ?? ''}
      />

      <div className="project-date-fields">
        <div className="project-field">
          <label htmlFor="project-start">Başlangıç tarihi</label>
          <input
            id="project-start"
            name="start_date"
            type="date"
            defaultValue={initialData?.start_date ?? ''}
            required
          />
        </div>

        <div className="project-field">
          <label htmlFor="project-end">Bitiş tarihi</label>
          <input
            id="project-end"
            name="end_date"
            type="date"
            defaultValue={initialData?.end_date ?? ''}
            required
          />
        </div>
      </div>

      {error && (
        <p className="form-message form-error" role="alert">
          {error}
        </p>
      )}

      <div className="project-form-actions">
        <button type="submit">Önizle</button>
        <button type="button" onClick={onCancel}>
          Geri Dön
        </button>
      </div>
    </form>
  )
}

export default ProjectForm