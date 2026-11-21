import { useState } from 'react'
import ProjectForm from './ProjectForm'
import type { ProjectInput } from '../types/project'
import './Projects.css'

type ProjectsProps = {
  fullName: string
  onOpenProfile: () => void
  onLogout: () => void
}

function Projects({ fullName, onOpenProfile, onLogout }: ProjectsProps) {
  const [showForm, setShowForm] = useState(false)
  const [preview, setPreview] = useState<ProjectInput | null>(null)

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="projects-title">
        <p className="brand">AcadFlow</p>
        <h1 id="projects-title">Projelerim</h1>
        <p>Hoş geldin, {fullName}.</p>

        {showForm ? (
          <ProjectForm
            initialData={preview}
            onPreview={(project) => {
              setPreview(project)
              setShowForm(false)
            }}
            onCancel={() => setShowForm(false)}
          />
        ) : (
          <>
            {preview ? (
              <article
                className="project-preview"
                aria-labelledby="preview-title"
              >
                <p className="form-message" role="status">
                  Önizleme: Bu proje henüz kaydedilmedi.
                </p>

                <h2 id="preview-title">{preview.title}</h2>

                <p>
                  <strong>Tür:</strong> {preview.project_type}
                </p>

                {preview.description && <p>{preview.description}</p>}

                {preview.objectives && (
                  <>
                    <h3>Hedefler</h3>
                    <p>{preview.objectives}</p>
                  </>
                )}

                <p>
                  <strong>Başlangıç:</strong>{' '}
                  <time dateTime={preview.start_date}>
                    {preview.start_date.split('-').reverse().join('.')}
                  </time>
                </p>

                <p>
                  <strong>Bitiş:</strong>{' '}
                  <time dateTime={preview.end_date}>
                    {preview.end_date.split('-').reverse().join('.')}
                  </time>
                </p>
              </article>
            ) : (
              <p>Proje listesi bu alanda görüntülenecek.</p>
            )}

            <nav
              className="projects-nav"
              aria-label="Proje ve hesap işlemleri"
            >
              <button type="button" onClick={() => setShowForm(true)}>
                {preview
                  ? 'Proje Bilgilerini Düzenle'
                  : 'Proje Formunu Aç'}
              </button>

              <button type="button" onClick={onOpenProfile}>
                Profilim
              </button>

              <button type="button" onClick={onLogout}>
                Çıkış Yap
              </button>
            </nav>
          </>
        )}
      </section>
    </main>
  )
}

export default Projects