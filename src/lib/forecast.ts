import { addMonths, toDay, YEAR_DAYS, yearsBetween } from './dates'
import { codes, jobsFor } from './data'
import type { CarRecord, Garage, Job, Life } from './types'

export const HORIZON = 60
const DEFAULT_RATE = 12_000

/** Weibull cumulative hazard, fitted so 20% have failed at `a` and 80% at `b`. */
export function hazard([a, b]: [number, number], x: number): number {
  if (x <= 0) return 0
  const k = Math.log(Math.log(5) / Math.log(1.25)) / Math.log(b / a)
  return Math.log(5) * (x / b) ** k
}

/** Share of parts still working. Whichever of miles or years is further along decides. */
export function survival(life: Life, miles: number, years: number): number {
  const h = Math.max(life.miles ? hazard(life.miles, miles) : 0, life.years ? hazard(life.years, years) : 0)
  return Math.exp(-h)
}

export interface Odometer {
  today: string
  miles: number
  rate: number
  rateFrom: 'entered' | 'readings' | 'average'
  inService: string
  at: (iso: string) => number
}

export function odometer(g: Garage, today: string): Odometer {
  const v = g.vehicle
  const inService = `${Math.max(v.year, 1950) - 1}-10-01`
  const readings = g.records
    .filter((r) => r.miles !== undefined)
    .map((r) => ({ day: toDay(r.date), miles: r.miles as number }))
    .concat({ day: toDay(v.milesDate), miles: v.miles })
    .filter((r) => r.day <= toDay(today))
    .sort((a, b) => a.day - b.day)
  const points = [{ day: toDay(inService), miles: 0 }]
  for (const r of readings) {
    const last = points[points.length - 1]!
    if (r.day > last.day && r.miles >= last.miles) points.push(r)
  }
  const last = points[points.length - 1]!
  const base = [...points].reverse().find((p) => last.day - p.day >= YEAR_DAYS)
  const measured = base ? ((last.miles - base.miles) / (last.day - base.day)) * YEAR_DAYS : 0
  const rate = v.milesPerYear || measured || DEFAULT_RATE
  const at = (iso: string) => {
    const day = toDay(iso)
    if (day >= last.day) return last.miles + ((day - last.day) / YEAR_DAYS) * rate
    const i = points.findIndex((p) => p.day > day)
    if (i <= 0) return 0
    const [p, q] = [points[i - 1]!, points[i]!]
    return p.miles + ((q.miles - p.miles) * (day - p.day)) / (q.day - p.day)
  }
  const rateFrom = v.milesPerYear ? 'entered' : measured ? 'readings' : 'average'
  return { today, miles: at(today), rate, rateFrom, inService, at }
}

export type Basis = 'record' | 'original' | 'unknown'

export interface Outlook {
  job: Job
  basis: Basis
  replaced?: { date: string; miles: number }
  /** Chance of failure by month 0..HORIZON. */
  curve: number[]
  reported?: CarRecord
  suspectedBy: string[]
  accident?: CarRecord
}

const NEAR_FRONT = 420
const FAR_REAR = 700

function inZone(job: Job, zone: CarRecord['zone']): boolean {
  if (!job.pos || !zone) return false
  switch (zone) {
    case 'front':
      return job.pos[0] < NEAR_FRONT
    case 'rear':
      return job.pos[0] > FAR_REAR
    case 'side':
      return job.system === 'Suspension' || job.system === 'Steering'
    default: {
      const never: never = zone
      return never
    }
  }
}

/** Chance that a part of unknown age fails within each month, for a part replaced over and over. */
function steadyState(life: Life, rate: number): number[] {
  const sums = [0]
  let total = 0
  for (let m = 0; m < 720; m++) {
    total += survival(life, ((m + 0.5) / 12) * rate, (m + 0.5) / 12)
    if (m < HORIZON) sums.push(total)
  }
  return sums.map((s) => s / total)
}

export function curveFor(life: Life, basis: Basis, miles: number, years: number, rate: number): number[] {
  const months = Array.from({ length: HORIZON + 1 }, (_, m) => m)
  const now = survival(life, miles, years)
  const later = (m: number) => survival(life, miles + (m / 12) * rate, years + m / 12)
  if (basis !== 'unknown') return months.map((m) => (m === 0 ? 0 : now > 1e-12 ? 1 - later(m) / now : 1))
  // With no record, the part is either original and still alive, or was replaced at an unknown time.
  const steady = steadyState(life, rate)
  return months.map((m) => now - later(m) + (1 - now) * steady[m]!)
}

export function resolvedBy(fault: CarRecord, records: CarRecord[], jobs: Map<string, Job>): boolean {
  const targets = fault.jobs.length ? fault.jobs : (codes.get(fault.code ?? '')?.causes ?? [])
  return records.some(
    (r) => r.kind === 'service' && r.date >= fault.date && r.jobs.some((id) => targets.includes(id) || (jobs.get(id)?.covers ?? []).some((c) => targets.includes(c))),
  )
}

export const openFaults = (g: Garage) => {
  const jobs = jobsFor(g.vehicle)
  return g.records.filter((r) => r.kind === 'fault' && !resolvedBy(r, g.records, jobs))
}

export function lastReplaced(g: Garage, jobId: string, jobs = jobsFor(g.vehicle)): CarRecord | undefined {
  return g.records
    .filter((r) => r.kind === 'service' && r.jobs.some((id) => id === jobId || jobs.get(id)?.covers?.includes(jobId)))
    .sort((a, b) => b.date.localeCompare(a.date))[0]
}

export interface Forecast {
  odo: Odometer
  outlooks: Outlook[]
}

export function forecast(g: Garage, today: string): Forecast {
  const jobs = jobsFor(g.vehicle)
  const odo = odometer(g, today)
  const faults = openFaults(g)
  const accidents = g.records.filter((r) => r.kind === 'accident')
  const outlooks: Outlook[] = []
  for (const job of jobs.values()) {
    const reported = faults.find((f) => f.jobs.includes(job.id))
    if (!job.life && !reported && !job.knownFault) continue
    const rec = lastReplaced(g, job.id, jobs)
    const basis: Basis = rec ? 'record' : g.vehicle.original.includes(job.id) ? 'original' : 'unknown'
    const since = rec ? { date: rec.date, miles: rec.miles ?? odo.at(rec.date) } : { date: odo.inService, miles: 0 }
    const curve = job.life
      ? curveFor(job.life, basis, Math.max(0, odo.miles - since.miles), Math.max(0, yearsBetween(since.date, today)), odo.rate)
      : []
    outlooks.push({
      job,
      basis,
      replaced: rec ? since : undefined,
      curve,
      reported,
      suspectedBy: faults.filter((f) => f.code && codes.get(f.code)?.causes.includes(job.id)).map((f) => f.code as string),
      accident: accidents.find((a) => inZone(job, a.zone) && !(rec && rec.date > a.date)),
    })
  }
  const rank = (o: Outlook) => (o.reported ? 3 : 0) + (o.curve[12] ?? -1)
  outlooks.sort((a, b) => rank(b) - rank(a))
  return { odo, outlooks }
}

export const midPrice = (job: Job) => (job.price.low + job.price.high) / 2

/** Average cost across many similar cars, counting at most one failure per part. */
export const expectedCost = (outlooks: Outlook[], month: number) =>
  outlooks.reduce((sum, o) => sum + (o.reported ? 0 : (o.curve[month] ?? 0) * midPrice(o.job)), 0)

export const monthLabel = (today: string, month: number) =>
  new Date(`${addMonths(today, month)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })

