import { useEffect, useId, useRef, useState } from 'react'
import { getOverview, reportCsv, ReportApiError } from '../services/reportService'
import type { OverviewReport, ReportProjectOption } from '../types/report'
import { statusNames } from '../utils/taskDraft'
import './ProjectReports.css'

type Props = { userId: number; onBack: () => void; onOpenProject: (id: number) => void; onBusyChange: (value: boolean) => void }
type State = { kind: 'loading' } | { kind: 'error'; message: string; accessDenied: boolean } | { kind: 'ready'; report: OverviewReport }
const number = (value: number) => value.toLocaleString('tr-TR')
const time = (value: string) => new Date(value).toLocaleString('tr-TR', {
  timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
})
const date = (value: string) => value.split('-').reverse().join('.')
const activityNames = { task: 'Görev oluşturuldu', submission: 'Teslim eklendi', review: 'İnceleme kaydedildi', meeting: 'Toplantı oluşturuldu' }
const roleNames: Record<string, string> = { owner: 'Proje sahibi', researcher: 'Araştırmacı', viewer: 'Görüntüleyici' }
const label = (names: Record<string, string>, value: string) => Object.hasOwn(names, value) ? names[value]! : value

function ReportsScreen({ userId, onBack, onOpenProject, onBusyChange }: Props) {
  const prefix = useId()
  const [projectId, setProjectId] = useState<number | null>(null)
  const [reload, setReload] = useState(0)
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [options, setOptions] = useState<ReportProjectOption[]>([])
  const [exportError, setExportError] = useState('')
  const callback = useRef(onBusyChange); callback.current = onBusyChange
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setState({ kind: 'loading' }); setExportError(''); callback.current(true)
    getOverview(userId, projectId, controller.signal).then(report => {
      if (active && !controller.signal.aborted) { setOptions(report.available_projects); setState({ kind: 'ready', report }) }
    }).catch((cause: unknown) => {
      if (!active || controller.signal.aborted) return
      const accessDenied = cause instanceof ReportApiError && [401, 403].includes(cause.status)
      if (accessDenied) setOptions([])
      setState({ kind: 'error', accessDenied, message: cause instanceof Error ? cause.message : 'Rapor yüklenemedi.' })
    }).finally(() => { if (active) callback.current(false) })
    return () => { active = false; controller.abort(); callback.current(false) }
  }, [userId, projectId, reload])

  function refresh(reset = false) {
    setState({ kind: 'loading' }); setExportError('')
    if (reset) { setProjectId(null); setOptions([]) }
    setReload(value => value + 1)
  }
  function exportReport(report: OverviewReport) {
    try {
      const href = URL.createObjectURL(new Blob([reportCsv(report)], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = href; link.download = `AcadFlow-Rapor-${report.as_of_date}${projectId === null ? '' : `-Proje-${projectId}`}.csv`
      document.body.append(link)
      try { link.click() } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(href), 1000) }
      setExportError('')
    } catch { setExportError('Rapor dosyası hazırlanamadı. Yeniden dene.') }
  }
  const report = state.kind === 'ready' ? state.report : null
  const projectName = (id: number) => report?.available_projects.find(p => p.id === id)?.title ?? 'Proje'
  const statuses = report ? [
    ['Yapılacak', report.totals.tasks.todo], ['Devam ediyor', report.totals.tasks.in_progress],
    ['İncelemede', report.totals.tasks.in_review], ['Revizyon istendi', report.totals.tasks.revision_requested],
    ['Onaylandı', report.totals.tasks.approved], ...(report.totals.tasks.other ? [['Diğer durumlar', report.totals.tasks.other]] : []),
  ] as [string, number][] : []

  return <section className="project-reports" aria-label="Proje paneli ve raporlar">
    <div className="report-toolbar">
      {state.kind !== 'error' && <label htmlFor={`${prefix}-project`}>Proje filtresi
        <select id={`${prefix}-project`} value={projectId ?? ''} disabled={options.length === 0}
          onChange={event => {
            setState({ kind: 'loading' }); setExportError('')
            setProjectId(event.target.value ? Number(event.target.value) : null)
          }}>
          <option value="">Tüm projelerim</option>
          {options.map(p => <option value={p.id} key={p.id}>{p.title}</option>)}
        </select>
      </label>}
      <div className="report-buttons">
        <button type="button" disabled={state.kind === 'loading'} onClick={() => refresh()}>Raporu Yenile</button>
        <button type="button" className="report-secondary" disabled={!report || report.project_count === 0}
          onClick={() => { if (report) exportReport(report) }}>CSV Raporunu İndir</button>
      </div>
    </div>
    {state.kind === 'loading' && <p role="status" className="report-notice">Raporlar hazırlanıyor…</p>}
    {state.kind === 'error' && <div className="report-notice report-error" role="alert">
      <p>{state.message}</p><p>Rapor alınamadığı için sayaçlar gösterilmiyor.</p>
      <button type="button" onClick={() => refresh(state.accessDenied)}>Yeniden Dene</button>
      {projectId !== null && <button type="button" className="report-secondary" onClick={() => refresh(true)}>Tüm Projelerime Dön</button>}
    </div>}
    {exportError && <p role="alert" className="report-notice report-error">{exportError}</p>}
    {report && <>
      <div className="report-intro">
        <div><p className="report-eyebrow">{projectId === null ? 'Tüm projelerim' : projectName(projectId)}</p>
          <h2>Proje Özeti</h2><p>Görevlerin ve teslimlerin güncel görünümü.</p></div>
        <p className="report-updated">Son güncelleme<br /><time dateTime={report.generated_at}>{time(report.generated_at)}</time><br />Türkiye saati</p>
      </div>
      {report.project_count === 0 && <p className="report-notice">Henüz üye olduğun bir proje yok. İlk projeni oluşturduğunda özeti burada görebilirsin.</p>}
      <div className="report-cards" aria-label="Özet sayaçları">
        {[
          ['Proje', report.project_count, 'Erişebildiğin projeler', 'project'],
          ['Açık Görev', report.totals.tasks.open, 'Henüz onaylanmamış görevler', 'open'],
          ['Onaylanan Görev', report.totals.tasks.approved, 'Tamamlanmış görevler', 'approved'],
          ['Geciken Görev', report.totals.tasks.overdue, 'Son tarihi geçmiş açık görevler', 'overdue'],
          ['İnceleme Bekleyen', report.totals.submissions.pending_review, 'Son teslim sürümleri', 'pending'],
          ['Yaklaşan Toplantı', report.totals.meetings.upcoming, 'Şu an ve sonrasında planlananlar', 'meeting'],
        ].map(([label, value, detail, key]) => <article className={`report-card report-card-${key}`} key={key} aria-label={String(label)}>
          <h3>{label}</h3><strong>{number(value as number)}</strong><p>{detail}</p>
        </article>)}
      </div>
      <div className="report-two-columns">
        <section className="report-panel" aria-labelledby={`${prefix}-progress`}>
          <h2 id={`${prefix}-progress`}>Görev İlerlemesi</h2>
          <p className="report-progress-number">%{number(report.totals.completion_percent)}</p>
          <progress value={report.totals.tasks.approved} max={Math.max(report.totals.tasks.total, 1)} aria-label="Onaylanan görev oranı" />
          <p>{number(report.totals.tasks.approved)} / {number(report.totals.tasks.total)} görev onaylandı.</p>
          <dl className="report-statuses">{statuses.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{number(value)}</dd></div>)}</dl>
        </section>
        <section className="report-panel" aria-labelledby={`${prefix}-submissions`}>
          <h2 id={`${prefix}-submissions`}>Teslim ve Onay</h2>
          <dl className="report-statuses">
            <div><dt>Teslimi bulunan görev</dt><dd>{number(report.totals.submissions.tasks_with_submissions)}</dd></div>
            <div><dt>Toplam teslim sürümü</dt><dd>{number(report.totals.submissions.total_versions)}</dd></div>
            <div><dt>Son sürümü onaylanan</dt><dd>{number(report.totals.submissions.latest_approved)}</dd></div>
            <div><dt>Son sürümüne revizyon istenen</dt><dd>{number(report.totals.submissions.latest_revision_requested)}</dd></div>
          </dl>
          <p className="report-explanation">İnceleme bekleyen sayaç, görevin son teslim sürümünü sayar. Önceki sürümler toplam sürüm sayısında korunur.</p>
        </section>
      </div>
      <section className="report-panel" aria-labelledby={`${prefix}-projects`}>
        <h2 id={`${prefix}-projects`}>Proje Bazında İlerleme</h2>
        {report.projects.length > 0 && <p className="report-table-hint">Tablonun diğer sütunlarını görmek için yana kaydırabilirsin.</p>}
        {report.projects.length > 0 ? <div className="report-table-wrap" tabIndex={0} role="region" aria-label="Proje rapor tablosu">
          <table><thead><tr><th scope="col">Proje</th><th scope="col">Açık / Toplam</th><th scope="col">Geciken</th><th scope="col">İnceleme Bekleyen</th><th scope="col">Tamamlanma</th><th scope="col">İşlem</th></tr></thead>
            <tbody>{report.projects.map(p => <tr key={p.project_id}>
              <th scope="row">{p.title}<small>{label(roleNames, p.role)}</small></th>
              <td>{number(p.tasks.open)} / {number(p.tasks.total)}</td><td>{number(p.tasks.overdue)}</td>
              <td>{number(p.submissions.pending_review)}</td><td>%{number(p.completion_percent)}</td>
              <td><button type="button" className="report-secondary" aria-label={`“${p.title}” projesini aç`} onClick={() => onOpenProject(p.project_id)}>Projeyi Aç</button></td>
            </tr>)}</tbody></table>
        </div> : <p>Gösterilecek proje bulunmuyor.</p>}
      </section>
      <div className="report-two-columns">
        <section className="report-panel" aria-labelledby={`${prefix}-late`}>
          <h2 id={`${prefix}-late`}>Geciken Görevler</h2>
          {report.overdue_tasks.length === 0 ? <p>Geciken görev bulunmuyor.</p> : <>
            <p>Son tarihi en eski {report.overdue_tasks.length} görev gösteriliyor.</p>
            <ul className="report-records">{report.overdue_tasks.map(task => <li key={task.id}>
              <strong>{task.title}</strong><span>{projectName(task.project_id)}</span>
              <span>Son tarih: {date(task.due_date)} · {label(statusNames, task.status)}</span>
              <button type="button" className="report-secondary" aria-label={`“${task.title}” görevinin projesini aç`}
                onClick={() => onOpenProject(task.project_id)}>Projeye Git</button>
            </li>)}</ul>
          </>}
        </section>
        <section className="report-panel" aria-labelledby={`${prefix}-activity`}>
          <h2 id={`${prefix}-activity`}>Son Etkinlikler</h2><p>En son 10 kayıt gösterilir.</p>
          {report.recent_activity.length === 0 ? <p>Henüz etkinlik kaydı bulunmuyor.</p> : <ol className="report-records report-activity">
            {report.recent_activity.map(item => <li key={`${item.kind}:${item.id}`}>
              <span className="report-event-label">{activityNames[item.kind]}</span><strong>{item.title}</strong>
              <span>{projectName(item.project_id)}</span><time dateTime={item.created_at}>{time(item.created_at)}</time>
            </li>)}
          </ol>}
        </section>
      </div>
      <p className="report-footnote">Görev sayıları alt görevleri de içerir. Gecikme, {date(report.as_of_date)} Türkiye tarihinden önce sonlanan ve onaylanmamış görevler üzerinden hesaplanır.</p>
    </>}
    <nav className="report-bottom-nav" aria-label="Rapor ekranından dönüş"><button type="button" className="report-secondary" onClick={onBack}>Projelerime Dön</button></nav>
  </section>
}

export default function ProjectReports(props: Props) {
  return <ReportsScreen key={props.userId} {...props} />
}
