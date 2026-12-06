import { addDays } from './model'
import type { Entry } from './model'

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function foldLine(value: string): string {
  const encoder = new TextEncoder()
  const lines: string[] = []
  let current = ''
  for (const character of value) {
    if (encoder.encode(current + character).length > 75) {
      lines.push(current)
      current = ` ${character}`
    } else current += character
  }
  lines.push(current)
  return lines.join('\r\n')
}

export function createCalendar(entries: Entry[]): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wuji//Registry//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:物记到期提醒',
  ]
  for (const entry of entries.filter(
    (entry) => entry.status === 'active' && entry.expiresOn,
  )) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(entry.id)}@wuji-registry`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${entry.expiresOn.replace(/-/g, '')}`,
      `DTEND;VALUE=DATE:${addDays(entry.expiresOn, 1).replace(/-/g, '')}`,
      `SUMMARY:${escapeText(`${entry.name} · 到期提醒`)}`,
      `DESCRIPTION:${escapeText(entry.description || '请检查到期时间并按需续期。')}`,
      'BEGIN:VALARM',
      `TRIGGER:-P${entry.reminderDays}D`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(`${entry.name} 即将到期`)}`,
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}

export function downloadFile(
  filename: string,
  content: string,
  type = 'application/json',
): void {
  const url = URL.createObjectURL(
    new Blob([content], { type: `${type};charset=utf-8` }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
