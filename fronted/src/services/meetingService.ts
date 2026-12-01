import type { DecisionTaskInput, Meeting, MeetingDecision, MeetingInput, MeetingParticipant } from '../types/meeting'
import { meetingTimestamp } from '../utils/meetingDate'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

export class MeetingApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'MeetingApiError'
    this.status = status
  }
}

export class MeetingSaveUnknown extends Error {
  constructor() {
    super('Kayıt sonucu doğrulanamadı. Tekrar göndermeden önce toplantıları yenileyip kaydı kontrol et.')
    this.name = 'MeetingSaveUnknown'
  }
}

function checkId(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('Kullanıcı veya toplantı kimliği geçersiz.')
}

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Toplantı yanıtı okunamadı.')
  return value as Record<string, unknown>
}

function nullableText(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new Error('Toplantı yanıtı okunamadı.')
  return value
}

function meeting(value: unknown, projectId: number): Meeting {
  const row = object(value)
  for (const key of ['id', 'project_id', 'created_by']) checkId(row[key] as number)
  if (row.project_id !== projectId || typeof row.title !== 'string' || !row.title.trim()
    || typeof row.creator_name !== 'string' || typeof row.scheduled_at !== 'string' || typeof row.created_at !== 'string') {
    throw new Error('Toplantı yanıtı beklenen projeye ait değil veya eksik.')
  }
  return {
    id: row.id as number, project_id: projectId, created_by: row.created_by as number,
    creator_name: row.creator_name, title: row.title, agenda: nullableText(row.agenda),
    scheduled_at: meetingTimestamp(row.scheduled_at), location_or_link: nullableText(row.location_or_link),
    notes: nullableText(row.notes), created_at: meetingTimestamp(row.created_at),
  }
}

function input(value: MeetingInput): MeetingInput {
  if (typeof value.title !== 'string' || !value.title.trim()) throw new Error('Toplantı başlığı boş bırakılamaz.')
  return {
    title: value.title.trim(), agenda: nullableText(value.agenda)?.trim() || null,
    scheduled_at: meetingTimestamp(value.scheduled_at),
    location_or_link: nullableText(value.location_or_link)?.trim() || null,
    notes: nullableText(value.notes)?.trim() || null,
  }
}

function errorMessage(data: unknown, status: number): string {
  if (typeof data === 'object' && data !== null && 'detail' in data && typeof data.detail === 'string') return data.detail
  switch (status) {
    case 401: return 'Oturum bilgisi doğrulanamadı. Yeniden giriş yap.'
    case 403: return 'Bu toplantı işlemi için yetkin bulunmuyor.'
    case 404: return 'Toplantı veya proje bulunamadı. Toplantıları yenile.'
    case 422: return 'Toplantı bilgilerini kontrol et.'
    default: return `Toplantı işlemi tamamlanamadı (${status}).`
  }
}

async function request(userId: number, path: string, signal: AbortSignal | undefined, body?: object, method = 'GET'): Promise<unknown> {
  checkId(userId)
  const writing = body !== undefined
  const headers: Record<string, string> = { Accept: 'application/json', 'X-User-Id': String(userId) }
  if (writing) headers['Content-Type'] = 'application/json'
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method, headers, signal, redirect: 'error', body: writing ? JSON.stringify(body) : undefined,
    })
  } catch (cause) {
    if (writing) throw new MeetingSaveUnknown()
    if (cause instanceof Error && cause.name === 'AbortError') throw cause
    throw new Error('Toplantılara ulaşılamadı. Bağlantını ve backend’i kontrol et.')
  }
  if (writing && (response.status >= 500 || response.status < 200 || response.status >= 300 && response.status < 400)) {
    throw new MeetingSaveUnknown()
  }
  let data: unknown
  try { data = await response.json() } catch {
    if (response.ok && writing) throw new MeetingSaveUnknown()
    if (!response.ok) throw new MeetingApiError(errorMessage(null, response.status), response.status)
    throw new Error('Toplantı yanıtı okunamadı.')
  }
  if (!response.ok) throw new MeetingApiError(errorMessage(data, response.status), response.status)
  return data
}

export async function listMeetings(userId: number, projectId: number, signal?: AbortSignal): Promise<Meeting[]> {
  checkId(projectId)
  const data = await request(userId, `/api/projects/${projectId}/meetings`, signal)
  if (!Array.isArray(data)) throw new Error('Toplantı listesi okunamadı.')
  const rows = data.map((value: unknown) => meeting(value, projectId))
  if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error('Toplantı listesinde yinelenen kayıt var.')
  return rows.sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at) || a.id - b.id)
}

export async function createMeeting(userId: number, projectId: number, value: MeetingInput, signal?: AbortSignal): Promise<Meeting> {
  checkId(projectId)
  const body = input(value)
  const data = await request(userId, `/api/projects/${projectId}/meetings`, signal, body, 'POST')
  try {
    const saved = meeting(data, projectId)
    if (saved.created_by !== userId || !matchesMeeting(saved, body)) throw new Error('Kayıt uyuşmuyor.')
    return saved
  } catch { throw new MeetingSaveUnknown() }
}

export async function updateMeeting(userId: number, projectId: number, meetingId: number, value: Partial<MeetingInput>, signal?: AbortSignal): Promise<Meeting> {
  checkId(projectId); checkId(meetingId)
  const body: Partial<MeetingInput> = {}
  if ('title' in value) {
    if (typeof value.title !== 'string' || !value.title.trim()) throw new Error('Toplantı başlığı boş bırakılamaz.')
    body.title = value.title.trim()
  }
  if ('scheduled_at' in value) {
    if (typeof value.scheduled_at !== 'string') throw new Error('Toplantı tarihi boş bırakılamaz.')
    body.scheduled_at = meetingTimestamp(value.scheduled_at)
  }
  for (const key of ['agenda', 'location_or_link', 'notes'] as const) {
    if (key in value) body[key] = nullableText(value[key])?.trim() || null
  }
  if (!Object.keys(body).length) throw new Error('Kaydedilecek değişiklik bulunmuyor.')
  const data = await request(userId, `/api/meetings/${meetingId}`, signal, body, 'PATCH')
  try {
    const saved = meeting(data, projectId)
    if (saved.id !== meetingId || !matchesMeeting(saved, body)) throw new Error('Kayıt uyuşmuyor.')
    return saved
  } catch { throw new MeetingSaveUnknown() }
}

export function matchesMeeting(row: Meeting, body: Partial<MeetingInput>): boolean {
  return Object.entries(body).every(([key, value]) => key === 'scheduled_at'
    ? Date.parse(row.scheduled_at) === Date.parse(String(value))
    : row[key as keyof MeetingInput] === value)
}

function participants(data: unknown, meetingId: number): MeetingParticipant[] {
  if (!Array.isArray(data)) throw new Error('Katılımcı listesi okunamadı.')
  const rows = data.map((value: unknown) => {
    const row = object(value)
    checkId(row.id as number); checkId(row.user_id as number)
    if (row.meeting_id !== meetingId || typeof row.full_name !== 'string'
      || !['pending', 'accepted', 'declined'].includes(String(row.response)) || typeof row.created_at !== 'string') {
      throw new Error('Katılımcı yanıtı doğrulanamadı.')
    }
    const answered = nullableText(row.responded_at)
    return { id: row.id as number, meeting_id: meetingId, user_id: row.user_id as number,
      full_name: row.full_name, response: row.response as MeetingParticipant['response'],
      created_at: meetingTimestamp(row.created_at), responded_at: answered ? meetingTimestamp(answered) : null }
  })
  if (new Set(rows.map((row) => row.user_id)).size !== rows.length || new Set(rows.map((row) => row.id)).size !== rows.length) {
    throw new Error('Katılımcı listesi yinelenen kayıt içeriyor.')
  }
  return rows
}

function decision(value: unknown, projectId: number, meetingId?: number): MeetingDecision {
  const row = object(value)
  for (const key of ['id', 'meeting_id', 'created_by']) checkId(row[key] as number)
  if (row.project_id !== projectId || meetingId !== undefined && row.meeting_id !== meetingId
    || typeof row.content !== 'string' || !row.content.trim() || typeof row.meeting_title !== 'string' || typeof row.created_at !== 'string') {
    throw new Error('Karar yanıtı beklenen projeye veya toplantıya ait değil.')
  }
  let task: MeetingDecision['task'] = null
  if (row.task !== null) {
    const item = object(row.task)
    checkId(item.id as number)
    if (item.project_id !== projectId || typeof item.title !== 'string' || typeof item.status !== 'string') throw new Error('Kararın görevi başka bir projeye ait veya eksik.')
    if (item.assignee_id !== null) checkId(item.assignee_id as number)
    const dueDate = nullableText(item.due_date)
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new Error('Görevin son tarihi okunamadı.')
    task = { id: item.id as number, project_id: projectId, title: item.title, status: item.status,
      assignee_id: item.assignee_id as number | null, assignee_name: nullableText(item.assignee_name), due_date: dueDate }
  }
  return { id: row.id as number, meeting_id: row.meeting_id as number, project_id: projectId,
    meeting_title: row.meeting_title, content: row.content, created_by: row.created_by as number,
    created_at: meetingTimestamp(row.created_at), task }
}

export async function listMeetingParticipants(userId: number, meetingId: number, signal?: AbortSignal): Promise<MeetingParticipant[]> {
  checkId(meetingId)
  return participants(await request(userId, `/api/meetings/${meetingId}/participants`, signal), meetingId)
}

export async function inviteMeetingParticipants(userId: number, meetingId: number, userIds: number[], signal?: AbortSignal): Promise<MeetingParticipant[]> {
  checkId(meetingId); userIds.forEach(checkId)
  if (!userIds.length || new Set(userIds).size !== userIds.length) throw new Error('Davet edilecek üyeleri seç.')
  const data = await request(userId, `/api/meetings/${meetingId}/participants`, signal, { user_ids: userIds }, 'POST')
  try {
    const rows = participants(data, meetingId)
    if (!userIds.every((id) => rows.some((row) => row.user_id === id))) throw new Error('Davet kaydı eksik.')
    return rows
  } catch { throw new MeetingSaveUnknown() }
}

export async function answerMeetingInvitation(userId: number, meetingId: number, answer: 'accepted' | 'declined', signal?: AbortSignal): Promise<MeetingParticipant> {
  checkId(meetingId)
  if (!['accepted', 'declined'].includes(answer)) throw new Error('Katılım yanıtı geçersiz.')
  const data = await request(userId, `/api/meetings/${meetingId}/participants/me`, signal, { response: answer }, 'PATCH')
  try {
    const row = participants([data], meetingId)[0]!
    if (row.user_id !== userId || row.response !== answer) throw new Error('Katılım yanıtı uyuşmuyor.')
    return row
  } catch { throw new MeetingSaveUnknown() }
}

export async function listMeetingDecisions(userId: number, projectId: number, meetingId: number, signal?: AbortSignal): Promise<MeetingDecision[]> {
  checkId(projectId); checkId(meetingId)
  const data = await request(userId, `/api/meetings/${meetingId}/decisions`, signal)
  if (!Array.isArray(data)) throw new Error('Kararlar okunamadı.')
  const rows = data.map((value: unknown) => decision(value, projectId, meetingId))
  if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error('Karar listesi yineleniyor.')
  return rows
}

export async function createMeetingDecision(userId: number, projectId: number, meetingId: number, content: string, signal?: AbortSignal): Promise<MeetingDecision> {
  checkId(projectId); checkId(meetingId)
  const trimmed = content.trim()
  if (!trimmed) throw new Error('Karar metni boş bırakılamaz.')
  const data = await request(userId, `/api/meetings/${meetingId}/decisions`, signal, { content: trimmed }, 'POST')
  try {
    const row = decision(data, projectId, meetingId)
    if (row.content !== trimmed || row.created_by !== userId || row.task !== null) throw new Error('Karar kaydı uyuşmuyor.')
    return row
  } catch { throw new MeetingSaveUnknown() }
}

export async function createTaskFromDecision(userId: number, projectId: number, meetingId: number, decisionId: number, input: DecisionTaskInput, signal?: AbortSignal): Promise<MeetingDecision> {
  checkId(projectId); checkId(meetingId); checkId(decisionId); checkId(input.assignee_id)
  if (!input.title.trim() || !input.expected_output.trim() || !['low', 'medium', 'high', 'critical'].includes(input.priority)
    || !/^\d{4}-\d{2}-\d{2}$/.test(input.due_date) || Number.isNaN(Date.parse(input.due_date))
    || new Date(`${input.due_date}T00:00:00Z`).toISOString().slice(0, 10) !== input.due_date) throw new Error('Görev bilgilerini tamamla.')
  const body: DecisionTaskInput = { title: input.title.trim(), expected_output: input.expected_output.trim(),
    assignee_id: input.assignee_id, due_date: input.due_date, priority: input.priority }
  const data = await request(userId, `/api/meeting-decisions/${decisionId}/task`, signal, body, 'POST')
  try {
    const row = decision(data, projectId, meetingId)
    if (row.id !== decisionId || row.task === null) throw new Error('Karar görevi doğrulanamadı.')
    return row
  } catch { throw new MeetingSaveUnknown() }
}

export async function listMeetingActions(userId: number, projectId: number, signal?: AbortSignal): Promise<MeetingDecision[]> {
  checkId(projectId)
  const data = await request(userId, `/api/projects/${projectId}/meeting-actions`, signal)
  if (!Array.isArray(data)) throw new Error('Önceki toplantıların görevleri okunamadı.')
  const rows = data.map((value: unknown) => decision(value, projectId))
  if (rows.some((row) => !row.task) || new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error('Toplantı görevleri doğrulanamadı.')
  return rows
}
