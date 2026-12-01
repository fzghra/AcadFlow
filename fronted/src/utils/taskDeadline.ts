export const deadlinePolicyVersion = 'acadflow.deadline.v1'
const openStatuses = new Set(['todo', 'in_progress', 'in_review', 'revision_requested'])
export type DeadlineState = 'closed' | 'missing' | 'unknown' | 'overdue' | 'due_soon' | 'later'

export function istanbulToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(value => value.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function taskDeadlineState(status: string, dueDate: string | null, now = new Date()): DeadlineState {
  if (status === 'approved') return 'closed'
  if (!openStatuses.has(status)) return 'unknown'
  if (dueDate === null) return 'missing'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return 'unknown'
  const due = new Date(`${dueDate}T00:00:00Z`)
  if (Number.isNaN(due.getTime()) || due.toISOString().slice(0, 10) !== dueDate) return 'unknown'
  const today = istanbulToday(now)
  if (dueDate < today) return 'overdue'
  const remainingDays = (due.getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000
  return remainingDays <= 2 ? 'due_soon' : 'later'
}

export function isTaskOverdue(task: { status: string; due_date: string | null }, now = new Date()): boolean {
  return taskDeadlineState(task.status, task.due_date, now) === 'overdue'
}
