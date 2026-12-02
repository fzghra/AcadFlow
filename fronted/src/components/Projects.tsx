import { useEffect, useRef, useState } from 'react'
import { createProject, listProjects } from '../services/projectService'
import type { Project, ProjectInput } from '../types/project'
import ProjectForm from './ProjectForm'
import ProjectDetails from './ProjectDetails'
import ProjectReports from './ProjectReports'
import InvitationsPanel from './InvitationsPanel'
import './Projects.css'

type ProjectsProps = {
  userId: number
  fullName: string
  onOpenProfile: () => void
  onLogout: () => void
}

type ProjectListState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; projects: Project[] }

type View =
  | { kind: 'projects' }
  | { kind: 'reports' }
  | { kind: 'details'; projectId: number }
  | { kind: 'invitations' }

function formatDate(value: string | null): string {
  return value ? value.split('-').reverse().join('.') : 'Belirtilmedi'
}

function Projects({ userId, fullName, onOpenProfile, onLogout }: ProjectsProps) {
  const [showForm, setShowForm] = useState(false)
  const [preview, setPreview] = useState<ProjectInput | null>(null)
  const [listState, setListState] = useState<ProjectListState>({ status: 'loading' })
  const [reload, setReload] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [message, setMessage] = useState('')
  const [view, setView] = useState<View>({ kind: 'projects' })
  const [isChildBusy, setIsChildBusy] = useState(false)
  const saveInProgress = useRef(false)
  const isMounted = useRef(false)
  const isBusy = isSaving || isChildBusy

  function openProject(projectId: number) {
    setMessage('')
    setView({ kind: 'details', projectId })
  }

  function returnToProjects() {
    setView({ kind: 'projects' })
    setReload((value) => value + 1)
  }

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setListState({ status: 'loading' })

    listProjects(userId, controller.signal)
      .then((projects) => {
        if (active) setListState({ status: 'ready', projects })
      })
      .catch((error: unknown) => {
        if (!active) return
        setListState({
          status: 'error',
          message: error instanceof Error ? error.message : 'Projeler yüklenemedi.',
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [userId, reload])

  async function saveProject() {
    if (!preview || saveInProgress.current) return
    saveInProgress.current = true
    setIsSaving(true)
    setSaveError('')
    setMessage('')

    try {
      const saved = await createProject(userId, preview)
      if (!isMounted.current) return
      setPreview(null)
      setShowForm(false)
      setMessage(`“${saved.title}” projesi kaydedildi.`)
      setListState({ status: 'loading' })
      setReload((value) => value + 1)
    } catch (error) {
      if (!isMounted.current) return
      setSaveError(error instanceof Error ? error.message : 'Proje kaydedilemedi.')
    } finally {
      saveInProgress.current = false
      if (isMounted.current) setIsSaving(false)
    }
  }

  return (
    <main className={`auth-page${view.kind === 'reports' ? ' reports-page' : ''}`}>
      <section className="auth-card" aria-labelledby="projects-title">
        <p className="brand">AcadFlow</p>
        <h1 id="projects-title">
          {view.kind === 'details' ? 'Proje Ayrıntıları' : view.kind === 'invitations' ? 'Davetlerim' : view.kind === 'reports' ? 'Panel ve Raporlar' : 'Projelerim'}
        </h1>
        <p>Hoş geldin, {fullName}.</p>

        {message && <p className="form-message" role="status">{message}</p>}

        {view.kind === 'reports' ? (
          <ProjectReports userId={userId} onBack={returnToProjects} onOpenProject={openProject} onBusyChange={setIsChildBusy} />
        ) : view.kind === 'details' ? (
          <ProjectDetails
            key={`${userId}:${view.projectId}`}
            userId={userId}
            projectId={view.projectId}
            onBack={returnToProjects}
            onBusyChange={setIsChildBusy}
          />
        ) : view.kind === 'invitations' ? (
          <InvitationsPanel
            key={userId}
            userId={userId}
            onBack={returnToProjects}
            onBusyChange={setIsChildBusy}
            onMembershipChanged={() => setReload((value) => value + 1)}
            onOpenProject={openProject}
          />
        ) : showForm ? (
          <ProjectForm
            initialData={preview}
            onPreview={(project) => {
              setPreview(project)
              setSaveError('')
              setShowForm(false)
            }}
            onCancel={() => setShowForm(false)}
          />
        ) : preview ? (
          <>
            <article className="project-preview" aria-labelledby="preview-title">
              <p role="status">Önizleme: Bu proje henüz kaydedilmedi.</p>
              <h2 id="preview-title">{preview.title}</h2>
              <p><strong>Tür:</strong> {preview.project_type}</p>
              {preview.description && <p><strong>Açıklama:</strong> {preview.description}</p>}
              {preview.objectives && <p><strong>Hedefler:</strong> {preview.objectives}</p>}
              <p><strong>Başlangıç:</strong> {formatDate(preview.start_date)}</p>
              <p><strong>Bitiş:</strong> {formatDate(preview.end_date)}</p>
            </article>

            {saveError && <p className="form-message form-error" role="alert">{saveError}</p>}

            <nav className="projects-nav" aria-label="Proje kayıt işlemleri">
              <button type="button" disabled={isSaving} onClick={() => { void saveProject() }}>
                {isSaving ? 'Kaydediliyor…' : 'Projeyi Kaydet'}
              </button>
              <button type="button" disabled={isSaving} onClick={() => setShowForm(true)}>
                Proje Bilgilerini Düzenle
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  setPreview(null)
                  setSaveError('')
                  setListState({ status: 'loading' })
                  setReload((value) => value + 1)
                }}
              >
                Önizlemeyi Kapat ve Listeye Dön
              </button>
            </nav>
          </>
        ) : (
          <>
            {listState.status === 'loading' && <p role="status">Projeler yükleniyor…</p>}
            {listState.status === 'error' && (
              <div>
                <p className="form-message form-error" role="alert">{listState.message}</p>
                <button type="button" onClick={() => setReload((value) => value + 1)}>
                  Yeniden Dene
                </button>
              </div>
            )}
            {listState.status === 'ready' && (
              <section aria-label="Kayıtlı projeler">
                {listState.projects.length === 0 ? (
                  <p>Henüz bir projen bulunmuyor. Yeni bir proje oluşturabilirsin.</p>
                ) : listState.projects.map((project) => (
                  <article
                    className="project-preview"
                    key={project.id}
                    aria-labelledby={`project-${project.id}-title`}
                  >
                    <h2 id={`project-${project.id}-title`}>{project.title}</h2>
                    <p><strong>Tür:</strong> {project.project_type}</p>
                    {project.description && <p><strong>Açıklama:</strong> {project.description}</p>}
                    {project.objectives && <p><strong>Hedefler:</strong> {project.objectives}</p>}
                    <p><strong>Başlangıç:</strong> {formatDate(project.start_date)}</p>
                    <p><strong>Bitiş:</strong> {formatDate(project.end_date)}</p>
                    <button type="button" disabled={isBusy} onClick={() => openProject(project.id)}>
                      Projeyi Aç
                    </button>
                  </article>
                ))}
              </section>
            )}

            <nav className="projects-nav" aria-label="Proje işlemleri">
              <button type="button" onClick={() => { setMessage(''); setSaveError(''); setView({ kind: 'reports' }) }}>
                Panel ve Raporlar
              </button>
              <button
                type="button"
                onClick={() => { setMessage(''); setSaveError(''); setShowForm(true) }}
              >
                Yeni Proje
              </button>
              <button type="button" onClick={() => setReload((value) => value + 1)}>
                Listeyi Yenile
              </button>
              <button
                type="button"
                onClick={() => { setMessage(''); setView({ kind: 'invitations' }) }}
              >
                Davetlerim
              </button>
            </nav>
          </>
        )}

        {!showForm && (
          <nav className="projects-nav" aria-label="Hesap işlemleri">
            <button type="button" disabled={isBusy} onClick={onOpenProfile}>Profilim</button>
            <button type="button" disabled={isBusy} onClick={onLogout}>Çıkış Yap</button>
          </nav>
        )}
      </section>
    </main>
  )
}

export default Projects
