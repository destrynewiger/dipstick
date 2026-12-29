const DAY = 86_400_000
export const YEAR_DAYS = 365.25

export const toDay = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY
export const fromDay = (day: number) => new Date(Math.round(day) * DAY).toISOString().slice(0, 10)
export const yearsBetween = (a: string, b: string) => (toDay(b) - toDay(a)) / YEAR_DAYS
export const addMonths = (iso: string, months: number) => fromDay(toDay(iso) + (months * YEAR_DAYS) / 12)

export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

export function validIso(y: number, m: number, d: number): string | undefined {
  const date = new Date(Date.UTC(y, m - 1, d))
  const ok = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  return ok && y >= 1950 && y <= 2100 ? date.toISOString().slice(0, 10) : undefined
}

export const niceDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
