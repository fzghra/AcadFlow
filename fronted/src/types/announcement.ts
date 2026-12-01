export const announcementChannels = ['email', 'app'] as const
export type AnnouncementChannel = typeof announcementChannels[number]
export const deliveryStatuses = ['queued', 'provider_accepted', 'delivered', 'read', 'failed'] as const
export type DeliveryStatus = typeof deliveryStatuses[number]

export type AnnouncementInput = {
  project_id: number
  title: string
  content: string
  recipient_user_ids: number[]
  channels: AnnouncementChannel[]
  idempotency_key: string
}

export type RecipientDelivery = {
  user_id: number
  full_name: string
  channel: AnnouncementChannel
  status: DeliveryStatus
  attempts: number
  updated_at: string
  error: string | null
}

export type AnnouncementRecord = {
  id: number
  project_id: number
  created_by: number
  title: string
  content: string
  created_at: string
  idempotency_key: string
  channels: AnnouncementChannel[]
  deliveries: RecipientDelivery[]
}

export type AnnouncementHistory = { items: AnnouncementRecord[]; next_cursor: string | null }

// Transport is implemented only after the teammate's actual OpenAPI is supplied.
// Unknown transport outcomes must throw; only definite rejections use AnnouncementRejectedError.
export type AnnouncementGateway = { available: false } | {
  available: true
  permissions: (userId: number, projectId: number, signal: AbortSignal) => Promise<{ can_send: boolean }>
  history: (userId: number, projectId: number, cursor: string | null, signal: AbortSignal) => Promise<unknown>
  send: (userId: number, input: AnnouncementInput, signal: AbortSignal) => Promise<unknown>
}
