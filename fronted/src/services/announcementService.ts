import type { ProjectMember } from '../types/project'
import type { AnnouncementGateway, AnnouncementHistory, AnnouncementInput, AnnouncementRecord } from '../types/announcement'
import { announcementChannels, deliveryStatuses } from '../types/announcement'
import { meetingTimestamp } from '../utils/meetingDate'

// No guessed routes, demo history, or real sends while the communication API is absent.
export const announcementGateway: AnnouncementGateway = { available: false }

export class AnnouncementRejectedError extends Error {
  readonly accessLost: boolean
  constructor(message: string, accessLost = false) {
    super(message)
    this.name = 'AnnouncementRejectedError'
    this.accessLost = accessLost
  }
}

export const channelNames = { email: 'E-posta', app: 'Uygulama bildirimi' } as const
export const deliveryStatusNames = {
  queued: 'Sırada', provider_accepted: 'Sağlayıcı kabul etti', delivered: 'Teslim edildi',
  read: 'Okundu', failed: 'Başarısız',
} as const

function id(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function string(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max
}
function malformed(): never { throw new Error('Gönderim bilgileri doğrulanamadı. Geçmişi yeniden yükle.') }

export function prepareAnnouncement(
  input: AnnouncementInput, members: ProjectMember[],
): AnnouncementInput {
  if (!id(input.project_id)) throw new Error('Proje seçimini kontrol et.')
  const title = input.title.trim(), content = input.content.trim()
  if (!title || title.length > 200) throw new Error('Başlık 1–200 karakter olmalı.')
  if (!content || content.length > 10000) throw new Error('Duyuru metni 1–10000 karakter olmalı.')
  if (!string(input.idempotency_key, 100)) throw new Error('Duyuru hazırlığı yenilenmeli.')
  const memberIds = new Set(members.map(member => member.user_id))
  const recipients = [...new Set(input.recipient_user_ids)].sort((a, b) => a - b)
  if (!recipients.length || recipients.length > 1000 || recipients.some(value => !id(value) || !memberIds.has(value))) {
    throw new Error('En az bir güncel proje üyesi seç. En fazla 1000 alıcı seçilebilir.')
  }
  const channels = [...new Set(input.channels)]
  if (!channels.length || channels.some(value => !announcementChannels.includes(value))) throw new Error('En az bir gönderim kanalı seç.')
  return { project_id: input.project_id, title, content, recipient_user_ids: recipients,
    channels: announcementChannels.filter(value => channels.includes(value)), idempotency_key: input.idempotency_key }
}

export function validateAnnouncement(value: unknown, projectId: number): AnnouncementRecord {
  if (!object(value) || !id(value.id) || value.project_id !== projectId || !id(value.created_by)
    || !string(value.title, 200) || !string(value.content, 10000) || !string(value.created_at, 100)
    || !string(value.idempotency_key, 100) || !Array.isArray(value.channels) || !value.channels.length
    || value.channels.some(channel => !announcementChannels.includes(channel))
    || new Set(value.channels).size !== value.channels.length
    || !Array.isArray(value.deliveries) || !value.deliveries.length || value.deliveries.length > 2000) malformed()
  meetingTimestamp(value.created_at as string)
  const seen = new Set<string>(), channelsByUser = new Map<number, Set<string>>(), names = new Map<number, string>()
  for (const entry of value.deliveries as unknown[]) {
    if (!object(entry) || !id(entry.user_id) || !string(entry.full_name, 500)
      || !(value.channels as unknown[]).includes(entry.channel) || !deliveryStatuses.includes(entry.status as never)
      || typeof entry.attempts !== 'number' || !Number.isSafeInteger(entry.attempts) || entry.attempts < 0
      || !string(entry.updated_at, 100) || !(entry.error === null || typeof entry.error === 'string' && entry.error.length <= 2000)) malformed()
    meetingTimestamp(entry.updated_at as string)
    const key = `${entry.user_id}:${entry.channel}`
    if (seen.has(key) || names.has(entry.user_id) && names.get(entry.user_id) !== entry.full_name) malformed()
    seen.add(key); names.set(entry.user_id, entry.full_name as string)
    const userChannels = channelsByUser.get(entry.user_id) ?? new Set<string>()
    userChannels.add(entry.channel as string); channelsByUser.set(entry.user_id, userChannels)
  }
  if ([...channelsByUser.values()].some(channels => channels.size !== (value.channels as unknown[]).length)) malformed()
  return value as unknown as AnnouncementRecord
}

export function validateHistory(value: unknown, projectId: number): AnnouncementHistory {
  if (!object(value) || !Array.isArray(value.items) || value.items.length > 100
    || !(value.next_cursor === null || string(value.next_cursor, 512))) malformed()
  const items = (value.items as unknown[]).map(item => validateAnnouncement(item, projectId))
  if (new Set(items.map(item => item.id)).size !== items.length) malformed()
  return { items, next_cursor: value.next_cursor as string | null }
}

export async function publishAnnouncement(
  gateway: AnnouncementGateway, userId: number, input: AnnouncementInput, signal: AbortSignal,
): Promise<AnnouncementRecord> {
  if (!gateway.available) throw new AnnouncementRejectedError('Gönderim hizmeti henüz bağlı değil.')
  const saved = validateAnnouncement(await gateway.send(userId, input, signal), input.project_id)
  const recipients = [...new Set(saved.deliveries.map(item => item.user_id))].sort((a, b) => a - b)
  if (saved.created_by !== userId || saved.idempotency_key !== input.idempotency_key
    || saved.title !== input.title || saved.content !== input.content
    || JSON.stringify(recipients) !== JSON.stringify(input.recipient_user_ids)
    || JSON.stringify([...saved.channels].sort()) !== JSON.stringify([...input.channels].sort())) malformed()
  return saved
}
