import type { Task, TaskCreateInput, TaskFilters } from '../types/task'
import { taskPriorities } from '../types/task'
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
    case 422: return 'Görev bilgileri kabul edilmedi. Sorumlu, öncelik ve tarih alanlarını kontrol et.'
    default: return `Görev işlemi tamamlanamadı. Sunucu yanıtı: ${status}.`
  }
}

async function request(userId: number, path: string, body?: TaskCreateInput, signal?: AbortSignal): Promise<unknown> {
  checkId(userId)
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: body ? 'POST' : 'GET',
      // Projede halen kullanılan kimlik başlığı. Token geçişi backend ile birlikte yapılacak.
      headers: { Accept: 'application/json', 'X-User-Id': String(userId), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'AbortError') throw cause
    throw new Error(body
      ? 'Kayıt sonucu doğrulanamadı. Yeniden denemeden önce görev listesini kontrol et.'
      : 'Görevler yüklenemedi. Sunucu bağlantısını kontrol et.')
  }
  let data: unknown
  try { data = await response.json() }
  catch {
    if (!response.ok) throw new TaskApiError(errorMessage(null, response.status), response.status)
    throw new Error(body
      ? 'Kayıt sonucu doğrulanamadı. Yeniden denemeden önce görev listesini kontrol et.'
      : 'Sunucudan geçerli görev yanıtı alınamadı.')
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
  const data = await request(userId, `/api/projects/${projectId}/tasks${suffix}`, undefined, signal)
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
  const data = await request(userId, `/api/projects/${projectId}/tasks`, body)
  try { return readTask(data, projectId) }
  catch { throw new Error('Kayıt yanıtı doğrulanamadı. Yeniden denemeden önce görev listesini kontrol et.') }
}
