export const zone = 'Asia/Kolkata'
const event = { username: 'nimit2801', eventTypeSlug: 'aaifg' }
const day = 86400000
export function indiaDate(ms: number) {
  return new Date(ms + 330 * 60000).toISOString().slice(0, 10)
}
export function windowIST(now: number) {
  const start = Date.parse(indiaDate(now + day) + 'T00:00:00+05:30')
  return { start, end: start + 21 * day }
}
export async function available(now = Date.now()) {
  const { start, end } = windowIST(now)
  const params = new URLSearchParams({
    ...event,
    timeZone: zone,
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
  })
  const res = await fetch('https://api.cal.com/v2/slots?' + params, {
    headers: { 'cal-api-version': '2024-09-04' },
    cache: 'no-store',
    signal: AbortSignal.timeout(9000),
  })
  if (!res.ok) throw Error('Calendar unavailable')
  const result = await res.json()
  if (!result.data || result.status !== 'success') throw Error('No calendar data')
  const times = Object.values(result.data as Record<string, { start: string }[]>)
    .flat()
    .map((s) => Date.parse(s.start))
    .filter((t) => t >= start && t < end)
  return [...new Set(times)].sort((a, b) => a - b).map((t) => new Date(t).toISOString())
}
export async function reserve(start: string, name: string, email: string) {
  const res = await fetch('https://api.cal.com/v2/bookings', {
    method: 'POST',
    headers: { 'cal-api-version': '2026-02-25', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...event, start, attendee: { name, email, timeZone: zone, language: 'en' } }),
    signal: AbortSignal.timeout(14000),
    cache: 'no-store',
  })
  if (res.status === 409) return 'unavailable'
  if (!res.ok) return res.status >= 500 ? 'unknown' : 'declined'
  const { data } = await res.json()
  return data?.status === 'accepted' ? 'booked' : data?.status === 'pending' ? 'pending' : 'unknown'
}
