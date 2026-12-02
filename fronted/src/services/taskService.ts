import type { ChecklistItem, ChecklistItemUpdate, SubtaskSummary, Task, TaskComment, TaskCreateInput, TaskDependency, TaskDetail, TaskFilters, TaskStatus, TaskUpdateInput } from '../types/task'
import { taskPriorities, taskStatuses } from '../types/task'
import { isTaskDate } from '../utils/taskDraft'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

export class TaskApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'TaskApiError'
    this.status = status
  }
}

export class TaskResultUnknownError extends Error {
  constructor(detail = false, message?: string) {
    super(message ?? (detail
      ? 'İşlem sonucu doğrulanamadı. Yeniden denemeden önce Görev Bilgilerini Yenile düğmesine bas.'
      : 'Kayıt sonucu doğrulanamadı. Yeniden denemeden önce görev listesini kontrol et.'))
    this.name = 'TaskResultUnknownError'
  }
}

function validId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function checkId(value: number) {
  if (!validId(value)) throw new Error('Kullanıcı, proje veya görev kimliği geçersiz.')
}

function errorMessage(data: unknown, status: number): string {
  if (typeof data === 'object' && data !== null) {
    if ('detail' in data && typeof data.detail === 'string') return data.detail
    if ('error' in data && typeof data.error === 'object' && data.error !== null &&
        'message' in data.error && typeof data.error.message === 'string') return data.error.message
  }
  switch (status) {
    case 401: return 'Oturum bilgisi doğrulanamadı. Yeniden giriş yap.'
    case 403: return 'Bu görev işlemi için yetkin bulunmuyor.'
    case 404: return 'Görev işlemi kullanılamıyor. Projeyi yeniden açıp dene.'
    case 422: return 'Girilen bilgiler kabul edilmedi. İşaretli alanları kontrol et.'
    default: return `Görev işlemi tamamlanamadı. Sunucu yanıtı: ${status}.`
  }
}

type RequestOptions = {
  body?: TaskCreateInput | ChecklistItemUpdate | TaskUpdateInput | { depends_on_task_id: number } | { status: TaskStatus }
  signal?: AbortSignal
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT'
  detail?: boolean
}

async function request(userId: number, path: string, { body, signal, method, detail = false }: RequestOptions = {}): Promise<unknown> {
  checkId(userId)
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: method ?? (body ? 'POST' : 'GET'),
      // Projede halen kullanılan kimlik başlığı. Token geçişi backend ile birlikte yapılacak.
      headers: { Accept: 'application/json', 'X-User-Id': String(userId), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (cause) {
    if (body) throw new TaskResultUnknownError(detail)
    if (cause instanceof Error && cause.name === 'AbortError') throw cause
    throw new Error('Görev bilgileri yüklenemedi. Sunucu bağlantısını kontrol et.')
  }
  if (body && (response.status >= 500 || response.status === 408)) throw new TaskResultUnknownError(detail)
  let data: unknown
  try { data = await response.json() }
  catch {
    if (!response.ok) throw new TaskApiError(errorMessage(null, response.status), response.status)
    if (body) throw new TaskResultUnknownError(detail)
    throw new Error('Sunucudan geçerli görev yanıtı alınamadı.')
  }
  if (!response.ok) throw new TaskApiError(errorMessage(data, response.status), response.status)
  return data
}

function readTask(data: unknown, projectId: number): Task {
  if (typeof data !== 'object' || data === null) throw new Error('Görev yanıtının biçimi geçersiz.')
  const value = data as Record<string, unknown>
  const nullableText = (field: unknown) => field == null || typeof field === 'string'
  if (!validId(value.id) || value.project_id !== projectId ||
      !validId(value.created_by) || typeof value.title !== 'string' || !value.title.trim() ||
      typeof value.status !== 'string' || !value.status.trim() ||
      typeof value.priority !== 'string' || !value.priority.trim() ||
      !nullableText(value.description) || !nullableText(value.expected_output) ||
      !nullableText(value.assignee_name) ||
      !nullableText(value.due_date) || (typeof value.due_date === 'string' && !isTaskDate(value.due_date)) ||
      !(value.assignee_id == null || validId(value.assignee_id)) ||
      !(value.parent_task_id == null || validId(value.parent_task_id))) {
    throw new Error('Görev yanıtı beklenen proje veya alanlarla eşleşmiyor.')
  }
  return {
    id: value.id,
    project_id: projectId,
    parent_task_id: (value.parent_task_id ?? null) as number | null,
    title: value.title,
    description: (value.description ?? null) as string | null,
    expected_output: (value.expected_output ?? null) as string | null,
    status: value.status,
    priority: value.priority,
    due_date: (value.due_date ?? null) as string | null,
    assignee_id: (value.assignee_id ?? null) as number | null,
    assignee_name: (value.assignee_name ?? null) as string | null,
    created_by: value.created_by,
  }
}

export async function listTasks(userId: number, projectId: number, filters: TaskFilters = {}, signal?: AbortSignal): Promise<Task[]> {
  checkId(projectId)
  const query = new URLSearchParams()
  if (filters.status) query.set('status_filter', filters.status)
  if (filters.assignee_id !== undefined) {
    checkId(filters.assignee_id)
    query.set('assignee_id', String(filters.assignee_id))
  }
  const suffix = query.size ? `?${query.toString()}` : ''
  const data = await request(userId, `/api/projects/${projectId}/tasks${suffix}`, { signal })
  if (!Array.isArray(data)) throw new Error('Sunucudan görev listesi bekleniyordu.')
  return data.map((task) => readTask(task, projectId))
}

export async function createTask(userId: number, projectId: number, input: TaskCreateInput): Promise<Task> {
  checkId(projectId)
  checkId(input.assignee_id)
  if (input.parent_task_id !== null) checkId(input.parent_task_id)
  if (!input.title.trim() || !input.expected_output.trim() || !isTaskDate(input.due_date) ||
      !taskPriorities.some((priority) => priority === input.priority)) {
    throw new Error('Başlık, beklenen çıktı, öncelik ve son tarih alanlarını kontrol et.')
  }
  // İstemciden proje kimliği, oluşturucu, durum veya desteklenmeyen kontrol listesi gönderilmez.
  const body: TaskCreateInput = {
    title: input.title.trim(), description: input.description.trim(),
    expected_output: input.expected_output.trim(), priority: input.priority,
    due_date: input.due_date, assignee_id: input.assignee_id, parent_task_id: input.parent_task_id,
  }
  const data = await request(userId, `/api/projects/${projectId}/tasks`, { body })
  try {
    const task = readTask(data, projectId)
    if (task.parent_task_id !== input.parent_task_id || task.id === input.parent_task_id) throw new Error('Üst görev uyuşmuyor.')
    return task
  }
  catch { throw new TaskResultUnknownError(false, 'Kayıt yanıtı doğrulanamadı. Yeniden denemeden önce görev listesini kontrol et.') }
}

function record(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('Görev ayrıntısı yanıtı geçersiz.')
  return data as Record<string, unknown>
}

function readChecklistItem(data: unknown, taskId: number, itemId?: number): ChecklistItem {
  const value = record(data)
  if (!validId(value.id) || (itemId !== undefined && value.id !== itemId) || value.task_id !== taskId ||
      typeof value.content !== 'string' || !value.content.trim() || typeof value.is_completed !== 'boolean') {
    throw new Error('Kontrol listesi yanıtı bu görevle eşleşmiyor.')
  }
  return { id: value.id, task_id: taskId, content: value.content, is_completed: value.is_completed }
}

function readSubtask(data: unknown, taskId: number): SubtaskSummary {
  const value = record(data)
  if (!validId(value.id) || value.id === taskId || typeof value.title !== 'string' || !value.title.trim() ||
      typeof value.status !== 'string' || !value.status.trim() || typeof value.priority !== 'string' || !value.priority.trim() ||
      !(value.assignee_id == null || validId(value.assignee_id)) ||
      !(value.due_date == null || (typeof value.due_date === 'string' && isTaskDate(value.due_date)))) {
    throw new Error('Alt görev yanıtı geçersiz.')
  }
  return {
    id: value.id, title: value.title, status: value.status, priority: value.priority,
    assignee_id: (value.assignee_id ?? null) as number | null,
    due_date: (value.due_date ?? null) as string | null,
  }
}

function readComment(data: unknown, taskId: number): TaskComment {
  const value = record(data)
  // Backend saat dilimi belirtmediğinde tarih UTC olarak kaydedilmiştir.
  const createdAt = typeof value.created_at === 'string'
    ? /(?:Z|[+-]\d{2}:\d{2})$/i.test(value.created_at) ? value.created_at : `${value.created_at}Z`
    : ''
  if (!validId(value.id) || value.task_id !== taskId || !validId(value.user_id) ||
      typeof value.author_name !== 'string' || typeof value.content !== 'string' || !value.content.trim() ||
      !/^\d{4}-\d{2}-\d{2}T/.test(createdAt) || !Number.isFinite(Date.parse(createdAt))) {
    throw new Error('Yorum yanıtı bu görevle veya beklenen alanlarla eşleşmiyor.')
  }
  return {
    id: value.id, task_id: taskId, user_id: value.user_id, author_name: value.author_name,
    content: value.content, created_at: createdAt,
  }
}

function readDependency(data: unknown, taskId: number): TaskDependency {
  const value = record(data)
  if (!validId(value.id) || value.task_id !== taskId || !validId(value.depends_on_task_id) || value.depends_on_task_id === taskId ||
      typeof value.depends_on_task_title !== 'string' || !value.depends_on_task_title.trim() ||
      typeof value.depends_on_task_status !== 'string' || !value.depends_on_task_status.trim()) {
    throw new Error('Bağımlılık yanıtı bu görevle veya beklenen alanlarla eşleşmiyor.')
  }
  return { id: value.id, task_id: taskId, depends_on_task_id: value.depends_on_task_id,
    depends_on_task_title: value.depends_on_task_title, depends_on_task_status: value.depends_on_task_status }
}

function readItems<T extends { id: number }>(data: unknown, reader: (item: unknown) => T): T[] {
  if (data === undefined) return []
  if (!Array.isArray(data)) throw new Error('Görev ayrıntısında liste bekleniyordu.')
  const items = data.map(reader)
  if (new Set(items.map((item) => item.id)).size !== items.length) throw new Error('Görev ayrıntısında yinelenen kayıt var.')
  return items
}

export async function getTaskDetail(userId: number, projectId: number, taskId: number, signal?: AbortSignal): Promise<TaskDetail> {
  checkId(projectId); checkId(taskId)
  const data = record(await request(userId, `/api/tasks/${taskId}`, { signal }))
  const task = readTask(data, projectId)
  if (task.id !== taskId) throw new Error('Yanıt seçilen görevle eşleşmiyor.')
  const dependencies = readItems(data.dependencies, (item) => readDependency(item, taskId))
  if (new Set(dependencies.map((item) => item.depends_on_task_id)).size !== dependencies.length) {
    throw new Error('Görev ayrıntısında yinelenen bağımlılık var.')
  }
  return {
    ...task,
    subtasks: readItems(data.subtasks, (item) => readSubtask(item, taskId)),
    checklist_items: readItems(data.checklist_items, (item) => readChecklistItem(item, taskId)),
    comments: readItems(data.comments, (item) => readComment(item, taskId)),
    dependencies,
  }
}

async function writeTask(userId: number, projectId: number, taskId: number, path: string, options: RequestOptions): Promise<Task> {
  checkId(projectId); checkId(taskId)
  let data: unknown
  try { data = await request(userId, path, { ...options, detail: true }) }
  catch (cause) {
    if ((cause instanceof TaskApiError && (cause.status >= 500 || cause.status === 408)) ||
        (cause instanceof Error && cause.name === 'AbortError')) throw new TaskResultUnknownError(true)
    throw cause
  }
  try {
    const task = readTask(data, projectId)
    if (task.id !== taskId) throw new Error('Görev güncellemesi doğrulanamadı.')
    return task
  } catch { throw new TaskResultUnknownError(true) }
}

export async function updateTask(userId: number, projectId: number, taskId: number, input: TaskUpdateInput): Promise<Task> {
  const body: TaskUpdateInput = {}
  if (input.title !== undefined) {
    if (typeof input.title !== 'string' || !input.title.trim()) throw new Error('Görev başlığını gir.')
    body.title = input.title.trim()
  }
  for (const field of ['description', 'expected_output'] as const) {
    const value = input[field]
    if (value !== undefined) {
      if (value !== null && typeof value !== 'string') throw new Error('Görev metni geçersiz.')
      body[field] = value === null ? null : value.trim()
    }
  }
  if (input.priority !== undefined) {
    if (!taskPriorities.some((value) => value === input.priority)) throw new Error('Geçerli bir öncelik seç.')
    body.priority = input.priority
  }
  if (input.due_date !== undefined) {
    if (input.due_date !== null && (typeof input.due_date !== 'string' || !isTaskDate(input.due_date))) throw new Error('Geçerli bir son tarih gir.')
    body.due_date = input.due_date
  }
  if (input.assignee_id !== undefined) {
    if (input.assignee_id !== null) checkId(input.assignee_id)
    body.assignee_id = input.assignee_id
  }
  if (!Object.keys(body).length) throw new Error('Kaydedilecek bir değişiklik bulunmuyor.')
  const task = await writeTask(userId, projectId, taskId, `/api/tasks/${taskId}`, { method: 'PUT', body })
  if (Object.entries(body).some(([field, value]) => task[field as keyof Task] !== value)) throw new TaskResultUnknownError(true)
  return task
}

export async function transitionTaskStatus(userId: number, projectId: number, taskId: number, status: TaskStatus): Promise<Task> {
  if (!taskStatuses.some((value) => value === status)) throw new Error('Geçerli bir görev durumu seç.')
  const task = await writeTask(userId, projectId, taskId, `/api/tasks/${taskId}/status`, { method: 'PATCH', body: { status } })
  if (task.status !== status) throw new TaskResultUnknownError(true)
  return task
}

export async function addTaskDependency(userId: number, taskId: number, dependsOnTaskId: number): Promise<TaskDependency> {
  checkId(taskId); checkId(dependsOnTaskId)
  if (taskId === dependsOnTaskId) throw new Error('Bir görev kendisine bağlanamaz.')
  let data: unknown
  try {
    data = await request(userId, `/api/tasks/${taskId}/dependencies`, {
      body: { depends_on_task_id: dependsOnTaskId }, detail: true,
    })
  } catch (cause) {
    if ((cause instanceof TaskApiError && (cause.status >= 500 || cause.status === 408)) ||
        (cause instanceof Error && cause.name === 'AbortError')) throw new TaskResultUnknownError(true)
    throw cause
  }
  try {
    const dependency = readDependency(data, taskId)
    if (dependency.depends_on_task_id !== dependsOnTaskId) throw new Error('Bağlanan görev doğrulanamadı.')
    return dependency
  } catch { throw new TaskResultUnknownError(true) }
}

export async function addTaskComment(userId: number, taskId: number, content: string): Promise<TaskComment> {
  checkId(taskId)
  if (typeof content !== 'string' || !content.trim()) throw new Error('Yorumunu yaz.')
  const body = { content: content.trim() }
  let data: unknown
  try {
    data = await request(userId, `/api/tasks/${taskId}/comments`, { body, detail: true })
  } catch (cause) {
    if ((cause instanceof TaskApiError && (cause.status >= 500 || cause.status === 408)) ||
        (cause instanceof Error && cause.name === 'AbortError')) throw new TaskResultUnknownError(true)
    throw cause
  }
  try {
    const comment = readComment(data, taskId)
    if (comment.user_id !== userId || comment.content !== body.content) throw new Error('Yorum kaydı doğrulanamadı.')
    return comment
  } catch { throw new TaskResultUnknownError(true) }
}

export async function addChecklistItem(userId: number, taskId: number, content: string): Promise<ChecklistItem> {
  checkId(taskId)
  if (!content.trim()) throw new Error('Kontrol listesi maddesini yaz.')
  const data = await request(userId, `/api/tasks/${taskId}/checklist`, { body: { content: content.trim() }, detail: true })
  try { return readChecklistItem(data, taskId) }
  catch { throw new TaskResultUnknownError(true) }
}

export async function updateChecklistItem(userId: number, taskId: number, itemId: number, input: ChecklistItemUpdate): Promise<ChecklistItem> {
  checkId(taskId); checkId(itemId)
  const body: ChecklistItemUpdate = {}
  if (input.content !== undefined) {
    if (typeof input.content !== 'string' || !input.content.trim()) throw new Error('Kontrol listesi maddesini yaz.')
    body.content = input.content.trim()
  }
  if (input.is_completed !== undefined) {
    if (typeof input.is_completed !== 'boolean') throw new Error('Tamamlanma bilgisi geçersiz.')
    body.is_completed = input.is_completed
  }
  if (!Object.keys(body).length) throw new Error('Güncellenecek madde bilgisi bulunmuyor.')
  const data = await request(userId, `/api/checklist/${itemId}`, { method: 'PATCH', body, detail: true })
  try {
    const item = readChecklistItem(data, taskId, itemId)
    if ((body.is_completed !== undefined && item.is_completed !== body.is_completed) ||
        (body.content !== undefined && item.content !== body.content)) throw new Error('Madde güncellemesi doğrulanamadı.')
    return item
  }
  catch { throw new TaskResultUnknownError(true) }
}
