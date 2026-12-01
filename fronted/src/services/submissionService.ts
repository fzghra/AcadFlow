import type { Review, ReviewInput, Submission, SubmissionInput } from '../types/submission'
import { reviewDecisions } from '../types/submission'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')
export class SubmissionApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) { super(message); this.name = 'SubmissionApiError'; this.status = status }
}
export class SubmissionResultUnknownError extends Error {
  constructor() {
    super('Gönderimin sonucu doğrulanamadı. Teslimleri Yenile ile geçmişi kontrol et; aynı gönderim otomatik tekrarlanmayacak.')
    this.name = 'SubmissionResultUnknownError'
  }
}
const validId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
function checkId(value: number) { if (!validId(value)) throw new Error('Kullanıcı, görev veya teslim kimliği geçersiz.') }
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Teslim yanıtının biçimi geçersiz.')
  return value as Record<string, unknown>
}
function nullableText(value: unknown): value is string | null | undefined { return value == null || typeof value === 'string' }
export function checkSubmissionFile(file: File) {
  if (!file || !/\.(pdf|doc|docx)$/i.test(file.name)) throw new Error('PDF veya Word (.pdf, .doc, .docx) dosyası seç.')
  if (!Number.isSafeInteger(file.size) || file.size <= 0) throw new Error('Seçtiğin dosya boş. İçeriği olan bir dosya seç.')
}
export function submissionDownloadUrl(submission: Pick<Submission, 'id' | 'file_name' | 'download_url'>): string | null {
  if (!validId(submission.id) || !submission.file_name || !submission.download_url) return null
  const path = `/api/submissions/${submission.id}/download`
  const expected = `${API_BASE_URL}${path}`
  if (submission.download_url === path) return expected
  try { return new URL(submission.download_url).href === new URL(expected).href ? expected : null }
  catch { return null }
}
export function safeSubmissionUrl(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null
  } catch { return null }
}
function date(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) throw new Error('Teslim tarihi geçersiz.')
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`
  if (!Number.isFinite(Date.parse(normalized))) throw new Error('Teslim tarihi geçersiz.')
  return normalized
}
function readReview(data: unknown, submissionId: number): Review {
  const v = record(data)
  if (!validId(v.id) || v.submission_id !== submissionId || !validId(v.reviewer_id) ||
      typeof v.reviewer_name !== 'string' || !reviewDecisions.some((d) => d === v.decision) ||
      !(v.score == null || (typeof v.score === 'number' && Number.isInteger(v.score) && v.score >= 0 && v.score <= 100)) ||
      !nullableText(v.feedback)) throw new Error('İnceleme yanıtı bu teslimle eşleşmiyor.')
  return { id: v.id, submission_id: submissionId, reviewer_id: v.reviewer_id, reviewer_name: v.reviewer_name,
    decision: v.decision as Review['decision'], score: (v.score ?? null) as number | null,
    feedback: (v.feedback ?? null) as string | null, created_at: date(v.created_at) }
}
function readSubmission(data: unknown, taskId: number): Submission {
  const v = record(data)
  if (!validId(v.id) || v.task_id !== taskId || !validId(v.submitted_by) || !validId(v.version) ||
      typeof v.submitter_name !== 'string' || typeof v.status !== 'string' || !v.status.trim() ||
      !nullableText(v.content_url) || !nullableText(v.notes) || !nullableText(v.file_name) || !nullableText(v.download_url) ||
      !(v.reviews === undefined || Array.isArray(v.reviews))) {
    throw new Error('Teslim yanıtı bu görevle veya beklenen alanlarla eşleşmiyor.')
  }
  const reviews = (v.reviews ?? [] as unknown[]) as unknown[]
  const parsed = reviews.map((item) => readReview(item, v.id as number))
  if (new Set(parsed.map((item) => item.id)).size !== parsed.length) throw new Error('İnceleme kimlikleri yineleniyor.')
  return { id: v.id, task_id: taskId, submitted_by: v.submitted_by, submitter_name: v.submitter_name,
    version: v.version, content_url: (v.content_url ?? null) as string | null, notes: (v.notes ?? null) as string | null,
    file_name: (v.file_name ?? null) as string | null, download_url: (v.download_url ?? null) as string | null,
    status: v.status, created_at: date(v.created_at), reviews: parsed.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id) }
}
function message(data: unknown, status: number): string {
  if (data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string') return data.detail
  if (status === 401) return 'Oturum bilgisi doğrulanamadı. Yeniden giriş yap.'
  if (status === 403) return 'Bu teslim işlemi için yetkin bulunmuyor.'
  if (status === 404) return 'Görev veya teslim bulunamadı. Projeyi yeniden aç.'
  if (status === 409) return 'Başka bir teslim kaydedildi. Teslimleri Yenile ile güncel sürümü kontrol et.'
  if (status === 422) return 'Teslim bilgilerini ve puanı kontrol et.'
  return `Teslim işlemi tamamlanamadı. Sunucu yanıtı: ${status}.`
}
async function request(userId: number, path: string, body?: SubmissionInput | ReviewInput | FormData, signal?: AbortSignal): Promise<unknown> {
  checkId(userId)
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  if (signal?.aborted) controller.abort()
  const multipart = body instanceof FormData
  const timer = setTimeout(cancel, multipart ? 120000 : 20000)
  try {
    let response: Response
    try {
      response = await fetch(`${API_BASE_URL}${path}`, {
        method: body ? 'POST' : 'GET', headers: { Accept: 'application/json', 'X-User-Id': String(userId),
          ...(body && !multipart ? { 'Content-Type': 'application/json' } : {}) },
        body: multipart ? body : body ? JSON.stringify(body) : undefined, signal: controller.signal,
      })
    } catch (error) {
      if (body) throw new SubmissionResultUnknownError()
      if (signal?.aborted) throw error
      throw new Error('Teslimler yüklenemedi. Sunucu bağlantısını kontrol edip yeniden yenile.')
    }
    if (body && (response.status >= 500 || response.status === 408)) throw new SubmissionResultUnknownError()
    let data: unknown
    try { data = await response.json() }
    catch {
      if (body && response.ok) throw new SubmissionResultUnknownError()
      if (!response.ok) throw new SubmissionApiError(message(null, response.status), response.status)
      throw new Error('Sunucudan geçerli teslim yanıtı alınamadı.')
    }
    if (!response.ok) throw new SubmissionApiError(message(data, response.status), response.status)
    if (body && response.status !== 201) throw new SubmissionResultUnknownError()
    return data
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel) }
}
export async function listSubmissions(userId: number, taskId: number, signal?: AbortSignal): Promise<Submission[]> {
  checkId(taskId)
  const data = await request(userId, `/api/tasks/${taskId}/submissions`, undefined, signal)
  if (!Array.isArray(data)) throw new Error('Sunucudan teslim listesi bekleniyordu.')
  const items = data.map((item) => readSubmission(item, taskId))
  if (new Set(items.map((item) => item.id)).size !== items.length || new Set(items.map((item) => item.version)).size !== items.length) {
    throw new Error('Teslim listesinde aynı sürüm veya kimlik birden fazla kez bulunuyor.')
  }
  return items.sort((a, b) => b.version - a.version)
}
export async function createSubmission(userId: number, taskId: number, input: SubmissionInput): Promise<Submission> {
  checkId(taskId)
  const content_url = input.content_url?.trim() || null, notes = input.notes?.trim() || null
  if (!content_url && !notes) throw new Error('Teslim bağlantısını veya teslim metnini gir.')
  if (content_url && !safeSubmissionUrl(content_url)) throw new Error('http:// veya https:// ile başlayan geçerli bir bağlantı gir.')
  const data = await request(userId, `/api/tasks/${taskId}/submissions`, { content_url, notes })
  try {
    const saved = readSubmission(data, taskId)
    if (saved.submitted_by !== userId || saved.content_url !== content_url || saved.notes !== notes) throw new Error('Teslim teyidi uyuşmuyor.')
    return saved
  } catch { throw new SubmissionResultUnknownError() }
}
export async function uploadSubmission(userId: number, taskId: number, file: File, notes: string | null): Promise<Submission> {
  checkId(taskId); checkSubmissionFile(file)
  const trimmedNotes = notes?.trim() || null
  const body = new FormData()
  body.append('file', file, file.name)
  if (trimmedNotes) body.append('notes', trimmedNotes)
  const data = await request(userId, `/api/tasks/${taskId}/submissions/upload`, body)
  try {
    const saved = readSubmission(data, taskId)
    if (saved.submitted_by !== userId || saved.file_name !== file.name || saved.notes !== trimmedNotes ||
        saved.content_url !== null || !submissionDownloadUrl(saved)) throw new Error('Dosya teslimi teyidi uyuşmuyor.')
    return saved
  } catch { throw new SubmissionResultUnknownError() }
}
export async function downloadSubmission(userId: number, submission: Submission, signal?: AbortSignal): Promise<{ blob: Blob; fileName: string }> {
  checkId(userId)
  const url = submissionDownloadUrl(submission)
  if (!url) throw new Error('Bu teslimin indirme bilgisi doğrulanamadı. Teslimleri Yenile ile tekrar kontrol et.')
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  if (signal?.aborted) controller.abort()
  const timer = setTimeout(cancel, 60000)
  try {
    const response = await fetch(url, { headers: { 'X-User-Id': String(userId), Accept: 'application/octet-stream' },
      signal: controller.signal, redirect: 'error' })
    if (!response.ok) {
      let data: unknown = null
      try { data = await response.json() } catch { /* Dosya hatası JSON içermeyebilir. */ }
      throw new SubmissionApiError(message(data, response.status), response.status)
    }
    const blob = await response.blob()
    if (blob.size === 0) throw new Error('İndirilen dosya boş.')
    const fileName = submission.file_name!.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_').replace(/[. ]+$/g, '').trim() || `teslim-v${submission.version}`
    return { blob, fileName }
  } catch (cause) {
    if (signal?.aborted || cause instanceof SubmissionApiError) throw cause
    throw new Error('Dosya indirilemedi. Sunucu bağlantısını kontrol edip yeniden dene.')
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel) }
}
export async function createReview(userId: number, submissionId: number, input: ReviewInput): Promise<Review> {
  checkId(submissionId)
  if (!reviewDecisions.some((value) => value === input.decision) ||
      !(input.score === null || (Number.isInteger(input.score) && input.score >= 0 && input.score <= 100))) {
    throw new Error('İnceleme kararını ve 0–100 arasındaki tam sayı puanı kontrol et.')
  }
  const body: ReviewInput = { decision: input.decision, score: input.score, feedback: input.feedback?.trim() || null }
  if (body.decision === 'revision_requested' && !body.feedback) throw new Error('İstenen düzeltmeleri açıklama alanına yaz.')
  const data = await request(userId, `/api/submissions/${submissionId}/reviews`, body)
  try {
    const saved = readReview(data, submissionId)
    if (saved.reviewer_id !== userId || saved.decision !== body.decision || saved.score !== body.score || saved.feedback !== body.feedback) {
      throw new Error('İnceleme teyidi uyuşmuyor.')
    }
    return saved
  } catch { throw new SubmissionResultUnknownError() }
}
