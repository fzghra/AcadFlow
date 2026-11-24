export const taskPriorities = ['low', 'medium', 'high', 'urgent'] as const

export type TaskPriority = typeof taskPriorities[number]

// Bu tip yalnızca web önizlemesi içindir; görev API sözleşmesi henüz tanımlanmadı.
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
