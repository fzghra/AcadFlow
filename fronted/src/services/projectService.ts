import type {
  Invitation,
  InvitationResult,
  InvitationRole,
  Project,
  ProjectDetail,
  ProjectInput,
  ProjectMember,
} from '../types/project'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '')

export class ProjectApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ProjectApiError'
    this.status = status
  }
}

function checkId(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error('Kullanıcı veya kayıt kimliği geçersiz.')
  }
}

function errorMessage(data: unknown, status: number): string {
  if (
    typeof data === 'object' &&
    data !== null &&
    'detail' in data &&
    typeof data.detail === 'string'
  ) {
    return data.detail
  }

  switch (status) {
    case 401:
      return 'Kullanıcı bilgisi doğrulanamadı. Yeniden giriş yap.'
    case 403:
      return 'Bu işlem için yetkin bulunmuyor.'
    case 404:
      return 'İstenen kayıt bulunamadı.'
    case 422:
      return 'Gönderilen bilgileri kontrol et.'
    default:
      return `İşlem tamamlanamadı. Sunucu yanıtı: ${status}.`
  }
}

async function request<T>(
  userId: number,
  path: string,
  options: { method?: 'GET' | 'POST'; body?: object; signal?: AbortSignal } = {},
): Promise<T> {
  checkId(userId)

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-User-Id': String(userId),
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new Error('Sunucuya ulaşılamadı. Backend’in çalıştığını kontrol et.')
  }

  let data: unknown
  try {
    data = await response.json()
  } catch {
    if (!response.ok) {
      throw new ProjectApiError(errorMessage(null, response.status), response.status)
    }
    throw new Error('Sunucudan beklenen yanıt alınamadı.')
  }

  if (!response.ok) {
    throw new ProjectApiError(errorMessage(data, response.status), response.status)
  }
  if (data === null) throw new Error('Sunucudan beklenen yanıt alınamadı.')
  return data as T
}

export function listProjects(userId: number, signal?: AbortSignal): Promise<Project[]> {
  return request(userId, '/api/projects', { signal })
}

export function createProject(userId: number, project: ProjectInput): Promise<Project> {
  const title = project.title.trim()
  const projectType = project.project_type.trim()
  if (!title || !projectType) {
    throw new Error('Proje başlığı ve türü boş bırakılamaz.')
  }
  if (project.start_date && project.end_date && project.end_date < project.start_date) {
    throw new Error('Bitiş tarihi başlangıç tarihinden önce olamaz.')
  }

  return request(userId, '/api/projects', {
    method: 'POST',
    body: {
      title,
      project_type: projectType,
      description: project.description.trim() || null,
      objectives: project.objectives.trim() || null,
      start_date: project.start_date || null,
      end_date: project.end_date || null,
    },
  })
}

export function getProject(
  userId: number,
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectDetail> {
  checkId(projectId)
  return request(userId, `/api/projects/${projectId}`, { signal })
}

export function listProjectMembers(
  userId: number,
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectMember[]> {
  checkId(projectId)
  return request(userId, `/api/projects/${projectId}/members`, { signal })
}

export function createInvitation(
  userId: number,
  projectId: number,
  email: string,
  role: InvitationRole,
): Promise<Invitation> {
  checkId(projectId)
  return request(userId, `/api/projects/${projectId}/invitations`, {
    method: 'POST',
    body: { invitee_email: email.trim().toLowerCase(), role },
  })
}

export function listMyInvitations(
  userId: number,
  signal?: AbortSignal,
): Promise<Invitation[]> {
  return request(userId, '/api/invitations/me', { signal })
}

export function respondToInvitation(
  userId: number,
  invitationId: number,
  action: 'accept' | 'reject',
): Promise<InvitationResult> {
  checkId(invitationId)
  return request(userId, `/api/invitations/${invitationId}/respond`, {
    method: 'POST',
    body: { action },
  })
}
