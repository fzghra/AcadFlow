export type TaskCounts = {
  total: number; open: number; approved: number; overdue: number
  todo: number; in_progress: number; in_review: number; revision_requested: number; other: number
}
export type SubmissionCounts = {
  total_versions: number; tasks_with_submissions: number; pending_review: number
  latest_approved: number; latest_revision_requested: number
}
export type MeetingCounts = { total: number; upcoming: number }
export type ReportCounts = { tasks: TaskCounts; submissions: SubmissionCounts; meetings: MeetingCounts; completion_percent: number }
export type ReportProjectOption = { id: number; title: string; role: string }
export type ProjectReport = ReportCounts & { project_id: number; title: string; role: string }
export type ReportActivity = { kind: 'task' | 'submission' | 'review' | 'meeting'; id: number; project_id: number; title: string; created_at: string }
export type ReportOverdueTask = { id: number; project_id: number; title: string; due_date: string; status: string }
export type OverviewReport = {
  generated_at: string; as_of_date: string; report_timezone: 'Europe/Istanbul'; selected_project_id: number | null
  available_projects: ReportProjectOption[]; project_count: number; totals: ReportCounts; projects: ProjectReport[]
  recent_activity: ReportActivity[]; overdue_tasks: ReportOverdueTask[]
}
