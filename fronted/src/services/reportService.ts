import type { MeetingCounts, OverviewReport, ReportCounts, SubmissionCounts, TaskCounts } from '../types/report'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')
export class ReportApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) { super(message); this.name = 'ReportApiError'; this.status = status }
}
const taskFields: (keyof TaskCounts)[] = ['total', 'open', 'approved', 'overdue', 'todo', 'in_progress', 'in_review', 'revision_requested', 'other']
const submissionFields: (keyof SubmissionCounts)[] = ['total_versions', 'tasks_with_submissions', 'pending_review', 'latest_approved', 'latest_revision_requested']
const meetingFields: (keyof MeetingCounts)[] = ['total', 'upcoming']
const invalid = () => new Error('Rapor verileri doğrulanamadı. Raporu yenileyip tekrar kontrol et.')
const validId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid()
  return value as Record<string, unknown>
}
function date(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
}
function timestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) && Number.isFinite(Date.parse(value))
}
function readCounts(value: unknown): ReportCounts {
  const v = record(value), tasks = record(v.tasks), submissions = record(v.submissions), meetings = record(v.meetings)
  if (!taskFields.every(key => count(tasks[key])) || !submissionFields.every(key => count(submissions[key])) ||
      !meetingFields.every(key => count(meetings[key])) || typeof v.completion_percent !== 'number' || !Number.isFinite(v.completion_percent)) throw invalid()
  const t = tasks as TaskCounts, s = submissions as SubmissionCounts, m = meetings as MeetingCounts
  const percent = t.total ? t.approved * 100 / t.total : 0
  if (t.open + t.approved !== t.total || t.todo + t.in_progress + t.in_review + t.revision_requested + t.approved + t.other !== t.total ||
      t.overdue > t.open || s.tasks_with_submissions > t.total || s.total_versions < s.tasks_with_submissions ||
      s.pending_review > t.in_review || s.pending_review + s.latest_approved + s.latest_revision_requested > s.tasks_with_submissions ||
      m.upcoming > m.total || v.completion_percent < 0 || v.completion_percent > 100 || Math.abs(v.completion_percent - percent) > 0.051) throw invalid()
  return { tasks: t, submissions: s, meetings: m, completion_percent: v.completion_percent }
}
export function readOverview(value: unknown, projectId: number | null): OverviewReport {
  const v = record(value)
  if (!timestamp(v.generated_at) || !date(v.as_of_date) || v.report_timezone !== 'Europe/Istanbul' ||
      v.selected_project_id !== projectId || !count(v.project_count) || !Array.isArray(v.available_projects) || !Array.isArray(v.projects) ||
      !Array.isArray(v.recent_activity) || !Array.isArray(v.overdue_tasks)) throw invalid()
  const options = v.available_projects.map(item => {
    const p = record(item)
    if (!validId(p.id) || typeof p.title !== 'string' || typeof p.role !== 'string') throw invalid()
    return { id: p.id, title: p.title, role: p.role }
  })
  if (new Set(options.map(p => p.id)).size !== options.length) throw invalid()
  const projects = v.projects.map(item => {
    const p = record(item), option = options.find(o => o.id === p.project_id)
    if (!validId(p.project_id) || !option || p.title !== option.title || p.role !== option.role ||
        (projectId !== null && p.project_id !== projectId)) throw invalid()
    return { ...readCounts(p), project_id: p.project_id, title: option.title, role: option.role }
  })
  const ids = new Set(projects.map(p => p.project_id))
  if (ids.size !== projects.length || v.project_count !== projects.length ||
      (projectId === null ? projects.length !== options.length : projects.length !== 1)) throw invalid()
  const totals = readCounts(v.totals)
  for (const [section, fields] of [['tasks', taskFields], ['submissions', submissionFields], ['meetings', meetingFields]] as const) {
    for (const field of fields) {
      const sum = projects.reduce((total, p) => total + (p[section] as unknown as Record<string, number>)[field]!, 0)
      if ((totals[section] as unknown as Record<string, number>)[field] !== sum) throw invalid()
    }
  }
  const recent = v.recent_activity.map(item => {
    const a = record(item)
    if (!['task', 'submission', 'review', 'meeting'].includes(String(a.kind)) || !validId(a.id) || !ids.has(a.project_id as number) ||
        typeof a.title !== 'string' || !timestamp(a.created_at)) throw invalid()
    return { kind: a.kind as 'task' | 'submission' | 'review' | 'meeting', id: a.id, project_id: a.project_id as number, title: a.title, created_at: a.created_at }
  })
  const overdue = v.overdue_tasks.map(item => {
    const t = record(item)
    if (!validId(t.id) || !ids.has(t.project_id as number) || typeof t.title !== 'string' || !date(t.due_date) ||
        t.due_date >= (v.as_of_date as string) || typeof t.status !== 'string' || t.status === 'approved') throw invalid()
    return { id: t.id, project_id: t.project_id as number, title: t.title, due_date: t.due_date, status: t.status }
  })
  if (recent.length > 10 || overdue.length > 10 || new Set(recent.map(a => `${a.kind}:${a.id}`)).size !== recent.length ||
      new Set(overdue.map(t => t.id)).size !== overdue.length || overdue.length > totals.tasks.overdue) throw invalid()
  return { generated_at: v.generated_at, as_of_date: v.as_of_date, report_timezone: 'Europe/Istanbul', selected_project_id: projectId,
    available_projects: options, project_count: v.project_count, totals, projects, recent_activity: recent, overdue_tasks: overdue }
}
export async function getOverview(userId: number, projectId: number | null, signal?: AbortSignal): Promise<OverviewReport> {
  if (!validId(userId) || (projectId !== null && !validId(projectId))) throw new Error('Rapor için kullanıcı veya proje bilgisi geçersiz.')
  const controller = new AbortController(), cancel = () => controller.abort()
  signal?.addEventListener('abort', cancel, { once: true }); if (signal?.aborted) controller.abort()
  const timer = setTimeout(cancel, 20000)
  try {
    let response: Response
    try {
      response = await fetch(`${API_BASE_URL}/api/reports/overview${projectId === null ? '' : `?project_id=${projectId}`}`, {
        headers: { Accept: 'application/json', 'X-User-Id': String(userId) }, signal: controller.signal, redirect: 'error',
      })
    } catch (error) {
      if (signal?.aborted) throw error
      throw new Error('Rapor alınamadı. Bağlantını kontrol edip yeniden dene.')
    }
    let data: unknown
    try { data = await response.json() } catch {
      if (!response.ok) throw new ReportApiError('Rapor hizmeti kullanılamıyor. Daha sonra yeniden dene.', response.status)
      throw invalid()
    }
    if (!response.ok) {
      const detail = data && typeof data === 'object' && 'detail' in data ? data.detail : undefined
      throw new ReportApiError(typeof detail === 'string' ? detail : 'Rapor yüklenemedi. Yeniden dene.', response.status)
    }
    return readOverview(data, projectId)
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel) }
}
function csvCell(value: string | number): string {
  let text = String(value)
  if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text
  return '"' + text.replace(/"/g, '""') + '"'
}
export function reportCsv(report: OverviewReport): string {
  const header = ['Proje', 'Toplam görev', 'Açık görev', 'Onaylanan görev', 'Geciken görev', 'İnceleme bekleyen teslim', 'Teslim sürümü', 'Tamamlanma (%)', 'Rapor tarihi (Türkiye)']
  const row = (title: string, c: ReportCounts) => [title, c.tasks.total, c.tasks.open, c.tasks.approved, c.tasks.overdue,
    c.submissions.pending_review, c.submissions.total_versions, String(c.completion_percent).replace('.', ','), report.as_of_date]
  return '\uFEFF' + [header, ...report.projects.map(p => row(p.title, p)), row('TOPLAM', report.totals)]
    .map(values => values.map(csvCell).join(';')).join('\r\n') + '\r\n'
}
