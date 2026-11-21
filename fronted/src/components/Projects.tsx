import './Projects.css'

type ProjectsProps = {
  fullName: string
  onOpenProfile: () => void
  onLogout: () => void
}

function Projects({ fullName, onOpenProfile, onLogout }: ProjectsProps) {
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="projects-title">
        <p className="brand">AcadFlow</p>
        <h1 id="projects-title">Projelerim</h1>
        <p>Hoş geldin, {fullName}.</p>
        <p>Proje listesi bu alanda görüntülenecek.</p>

        <nav className="projects-nav" aria-label="Hesap işlemleri">
          <button type="button" onClick={onOpenProfile}>
            Profilim
          </button>

          <button type="button" onClick={onLogout}>
            Çıkış Yap
          </button>
        </nav>
      </section>
    </main>
  )
}

export default Projects