import type { TaskStatus } from '../types/task'

// Güncel backend/main.py içindeki ALLOWED_TASK_TRANSITIONS ile aynı tablo.
export const taskTransitions: Record<TaskStatus, readonly TaskStatus[]> = {
  todo: ['in_progress'],
  in_progress: ['todo', 'in_review'],
  in_review: ['in_progress', 'revision_requested', 'approved'],
  revision_requested: ['in_progress', 'in_review'],
  approved: ['revision_requested'],
}

export function nextTaskStatuses(current: string, role?: string): readonly TaskStatus[] {
  if (!Object.hasOwn(taskTransitions, current) || (role !== 'owner' && role !== 'researcher')) return []
  const choices = taskTransitions[current as TaskStatus]
  return role === 'owner' ? choices : choices.filter((status) => status !== 'approved' && status !== 'revision_requested')
}

export const requiresApprovedDependencies = (status: string) => status === 'in_progress' || status === 'in_review'
