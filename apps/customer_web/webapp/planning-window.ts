// Fajify planning currently uses West Africa Time (Lagos, UTC+01:00).
const lagosOffsetMs = 60 * 60 * 1000
const dayMs = 24 * lagosOffsetMs
const periods: Record<string, readonly [number, number]> = {
  Morning: [6, 12], Afternoon: [12, 16], Evening: [16, 21], Night: [21, 24],
}
export function planningWindow(date: string, time: string, now = Date.now()) {
  const period = periods[time]
  if (!period || !date) return null
  const today = Math.floor((now + lagosOffsetMs) / dayMs) * dayMs
  let day: number
  if (date === 'Today') day = today
  else if (date === 'Tomorrow') day = today + dayMs
  else if (date === 'This Weekend') {
    const weekday = new Date(today).getUTCDay()
    day = today + (weekday === 0 ? 0 : 6 - weekday) * dayMs
  } else day = Date.parse(date + ' 00:00 UTC')
  if (!Number.isFinite(day) || day < today) return null
  const end = day + (period[1] - 1) * lagosOffsetMs
  const start = Math.max(day + (period[0] - 1) * lagosOffsetMs, now + 60_000)
  return start < end ? { startsAfter: new Date(start).toISOString(), startsBefore: new Date(end).toISOString() } : null
}
export function lagosSlot(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const instant = Date.parse(value + ':00+01:00')
  if (!Number.isFinite(instant) || new Date(instant + lagosOffsetMs).toISOString().slice(0,16) !== value) return null
  return new Date(instant).toISOString()
}
