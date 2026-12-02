import { useState } from 'react'
import type { Meeting } from '../types/meeting'
import { meetingDateInput } from '../utils/meetingDate'

type Props = { meetings: Meeting[]; disabled: boolean; onSelect: (id: number) => void }

function MeetingCalendar({ meetings, disabled, onSelect }: Props) {
  const [month, setMonth] = useState(() => meetingDateInput(new Date().toISOString()).slice(0, 7))
  const [day, setDay] = useState('')
  const [year, number] = month.split('-').map(Number) as [number, number]
  const first = new Date(Date.UTC(year, number - 1, 1))
  const count = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const offset = (first.getUTCDay() + 6) % 7
  const entries = meetings.map((row) => ({ row, date: meetingDateInput(row.scheduled_at).slice(0, 10) }))
  function move(change: number) {
    const next = new Date(Date.UTC(year, number - 1 + change, 1))
    setMonth(next.toISOString().slice(0, 7)); setDay('')
  }
  return <section className="meeting-calendar" aria-label="Toplantı takvimi">
    <div className="meeting-actions">
      <button type="button" aria-label="Önceki ay" onClick={() => move(-1)}>‹</button>
      <h3>{new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first)}</h3>
      <button type="button" aria-label="Sonraki ay" onClick={() => move(1)}>›</button>
    </div>
    <div className="meeting-calendar-grid">
      {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((name) => <span key={name}>{name}</span>)}
      {Array.from({ length: offset }, (_, index) => <span key={`empty-${index}`} />)}
      {Array.from({ length: count }, (_, index) => {
        const value = `${month}-${String(index + 1).padStart(2, '0')}`
        const total = entries.filter((entry) => entry.date === value).length
        return <button type="button" key={value} disabled={disabled} aria-pressed={day === value}
          aria-label={`${value}, ${total} toplantı`} onClick={() => setDay(value)}>
          {index + 1}{total > 0 && <span aria-hidden="true"> · {total}</span>}
        </button>
      })}
    </div>
    {day && <div className="meeting-calendar-day"><p>{day.split('-').reverse().join('.')}</p>
      {entries.filter((entry) => entry.date === day).length === 0 && <p>Bu gün için toplantı yok.</p>}
      {entries.filter((entry) => entry.date === day).map(({ row }) => <button type="button" disabled={disabled} key={row.id}
        onClick={() => onSelect(row.id)}>{meetingDateInput(row.scheduled_at).slice(11)} · {row.title}</button>)}
    </div>}
  </section>
}

export default MeetingCalendar
