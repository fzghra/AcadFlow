import type { ProjectMember } from '../types/project'
import { taskPriorities } from '../types/task'
import type { TaskDraft, TaskFormErrors, TaskFormValues, TaskPriority } from '../types/task'

export const priorityNames: Record<TaskPriority, string> = {
  low: 'Düşük',
  medium: 'Orta',
  high: 'Yüksek',
  critical: 'Kritik',
}

export const statusNames: Record<string, string> = {
  todo: 'Yapılacak',
  in_progress: 'Devam Ediyor',
  in_review: 'İnceleme Bekliyor',
  revision_requested: 'Revizyon İstendi',
  approved: 'Onaylandı',
}

export function emptyTaskForm(): TaskFormValues {
  return {
    title: '', assignee_id: '', priority: 'medium', due_date: '',
    description: '', expected_output: '', checklist_text: '',
  }
}

function isPriority(value: string): value is TaskPriority {
  return taskPriorities.some((priority) => priority === value)
}

export function isTaskDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0, 4)) < 1) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

type Result =
  | { ok: true; draft: TaskDraft }
  | { ok: false; errors: TaskFormErrors }

export function prepareTaskDraft(
  values: TaskFormValues,
  projectId: number,
  members: readonly ProjectMember[],
): Result {
  const errors: TaskFormErrors = {}
  const assigneeId = Number(values.assignee_id)
  if (!values.title.trim()) errors.title = 'Görev başlığını gir.'
  if (!Number.isSafeInteger(assigneeId) || assigneeId < 1 ||
      !members.some((member) => member.user_id === assigneeId)) {
    errors.assignee_id = 'Bu projenin üyelerinden bir sorumlu seç.'
  }
  if (!isPriority(values.priority)) errors.priority = 'Geçerli bir öncelik seç.'
  if (!isTaskDate(values.due_date)) errors.due_date = 'Geçerli bir son tarih gir.'
  if (!values.expected_output.trim()) errors.expected_output = 'Beklenen çıktıyı açıkla.'
  if (!Number.isSafeInteger(projectId) || projectId < 1) {
    errors.title = 'Proje bilgisi geçersiz. Projeyi yeniden aç.'
  }

  if (Object.keys(errors).length || !isPriority(values.priority)) return { ok: false, errors }
  return {
    ok: true,
    draft: {
      project_id: projectId,
      title: values.title.trim(),
      assignee_id: assigneeId,
      priority: values.priority,
      due_date: values.due_date,
      description: values.description.trim(),
      expected_output: values.expected_output.trim(),
      checklist: values.checklist_text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
    },
  }
}
