export const taskPriorities = ['low', 'medium', 'high', 'critical'] as const
export const taskStatuses = ['todo', 'in_progress', 'in_review', 'revision_requested', 'approved'] as const

export type TaskPriority = typeof taskPriorities[number]
export type TaskStatus = typeof taskStatuses[number]

export type TaskUpdateInput = {
  title?: string
  description?: string | null
  expected_output?: string | null
  priority?: TaskPriority
  due_date?: string | null
  assignee_id?: number | null
}

// Kontrol listesi ayrı bir uçtan kaydedilir; görev oluşturma gövdesine dahil edilmez.
export type TaskDraft = {
  project_id: number
  title: string
  assignee_id: number
  priority: TaskPriority
  due_date: string
  description: string
  expected_output: string
  checklist: string[]
}

export type TaskFormValues = {
  title: string
  assignee_id: string
  priority: string
  due_date: string
  description: string
  expected_output: string
  checklist_text: string
}

export type TaskFormErrors = Partial<Record<keyof TaskFormValues, string>>

export type TaskCreateInput = {
  title: string
  description: string
  expected_output: string
  priority: TaskPriority
  due_date: string
  assignee_id: number
  parent_task_id: number | null
}

export type Task = {
  id: number
  project_id: number
  parent_task_id: number | null
  title: string
  description: string | null
  expected_output: string | null
  status: string
  priority: string
  due_date: string | null
  assignee_id: number | null
  assignee_name: string | null
  created_by: number
}

export type TaskFilters = {
  status?: string
  assignee_id?: number
}

export type SubtaskSummary = Pick<Task, 'id' | 'title' | 'status' | 'priority' | 'assignee_id' | 'due_date'>

export type ChecklistItem = {
  id: number
  task_id: number
  content: string
  is_completed: boolean
}

export type ChecklistItemUpdate = {
  content?: string
  is_completed?: boolean
}

export type TaskComment = {
  id: number
  task_id: number
  user_id: number
  author_name: string
  content: string
  created_at: string
}

export type TaskDependency = {
  id: number
  task_id: number
  depends_on_task_id: number
  depends_on_task_title: string
  depends_on_task_status: string
}

export type TaskDetail = Task & {
  subtasks: SubtaskSummary[]
  checklist_items: ChecklistItem[]
  comments: TaskComment[]
  dependencies: TaskDependency[]
}
