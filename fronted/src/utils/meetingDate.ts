const datePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})?$/i

// The backend stores UTC in columns without a timezone and returns naive ISO strings.
export function meetingTimestamp(value: string): string {
  if (!datePattern.test(value)) throw new Error('Toplantı tarihi okunamadı.')
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`
  if (Number.isNaN(new Date(normalized).getTime())) throw new Error('Toplantı tarihi okunamadı.')
  return normalized
}

export function meetingDateInput(value: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(meetingTimestamp(value)))
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === name)!.value
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`
}

export function meetingInputTimestamp(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error('Geçerli bir toplantı tarihi ve saati gir.')
  }
  const date = new Date(`${value}:00+03:00`)
  if (Number.isNaN(date.getTime()) || meetingDateInput(date.toISOString()) !== value) {
    throw new Error('Geçerli bir toplantı tarihi ve saati gir.')
  }
  return date.toISOString()
}

export function formatMeetingDate(value: string): string {
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(meetingTimestamp(value)))
}

export function meetingLink(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch { return null }
}
