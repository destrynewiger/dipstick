import { codes, jobsFor, upsells } from './data'
import { niceDate, toDay, YEAR_DAYS } from './dates'
import { forecast, lastReplaced, openFaults } from './forecast'
import { matchesAny, matchJobs } from './match'
import type { Garage, Job } from './types'

export const AREAS = { low: 0.8, typical: 1, high: 1.3 } as const
export type Area = keyof typeof AREAS
export const DEALER = 1.45

export interface QuoteItem {
  label: string
  jobs: string[]
  amount?: number
  hours?: number
  upsell?: string
  /** A parts or labor line that could belong to more than one job above it. */
  shared?: boolean
}

export interface ParsedQuote {
  items: QuoteItem[]
  tax: number
  fees: number
  discount: number
  statedTotal?: number
}

const money = (line: string): number | undefined => {
  const cleaned = line.replace(/@?\s*\$?\s*[\d,.]+\s*\/\s*(hr|hour)\w*|@\s*\$?\s*[\d,.]+/gi, ' ')
  const marked = [...cleaned.matchAll(/\$\s*(\d[\d,]*(?:\.\d{1,2})?)/g)]
  const last = marked.at(-1)?.[1] ?? cleaned.match(/(?:^|\s)(\d[\d,]*\.\d{2}|\d{1,3}(?:,\d{3})+|\d{2,5})\s*$/)?.[1]
  return last ? Number(last.replace(/,/g, '')) : undefined
}

const strip = (line: string) =>
  line
    .replace(/\$\s*\d[\d,]*(\.\d{1,2})?/g, '')
    .replace(/\s\d[\d,]*(\.\d{2})?\s*$/, '')
    .replace(/^[\s\-•*\d.)]+(?=[A-Za-z])/, '')
    .replace(/[\s.:–-]+$/, '')
    .trim()

export function parseQuote(raw: string, jobs: Map<string, Job>): ParsedQuote {
  const q: ParsedQuote = { items: [], tax: 0, fees: 0, discount: 0 }
  // Sub-lines are the parts and labor under a heading that may already carry the full price.
  const subs = new Map<QuoteItem, number>()
  for (const line of raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const amount = money(line)
    const hours = Number(line.match(/(\d+(?:\.\d+)?)\s*(?:hrs?|hours?)\b/i)?.[1]) || undefined
    const upsell = upsells.find((u) => matchesAny(line, u.match))
    const hits = upsell ? [] : matchJobs(line, jobs)
    if (/^\W*(sub[- ]?total|(total )?(parts|labou?r) (sub)?total|total (parts|labou?r))\b/i.test(line)) continue
    if (/^\W*(grand |estimate[d]? |amount |invoice )?(total|due|balance)\b/i.test(line)) {
      if (amount !== undefined) q.statedTotal = amount
      continue
    }
    if (/\b(sales )?tax\b/i.test(line) && !hits.length) {
      q.tax += amount ?? 0
      continue
    }
    if (/\b(shop suppl|supplies|hazmat|hazardous|disposal|environmental|misc)/i.test(line) && !hits.length) {
      q.fees += amount ?? 0
      continue
    }
    if (/\b(discount|coupon)\b/i.test(line)) {
      q.discount += Math.abs(amount ?? 0)
      continue
    }
    const previous = q.items.at(-1)
    const isSub = /^\W*(parts?|labou?r)\b/i.test(line)
    const samePart = hits.length > 0 && previous !== undefined && hits.every((h) => previous.jobs.includes(h)) && /\b(parts?|labou?r)\b/i.test(line)
    if (isSub && !hits.length) {
      const above = jobsAbove(q.items, subs)
      // One job above: the line belongs to that job, as before.
      if (above.length <= 1 && previous) {
        subs.set(previous, (subs.get(previous) ?? 0) + (amount ?? 0))
        previous.hours ??= hours
        continue
      }
      if (above.length > 1) {
        // Keep the hourly rate in the label. The usual strip drops every dollar amount, including the rate.
        const label = line.replace(/\s*\$\s*[\d,]+(?:\.\d{1,2})?\s*$/, '').trim() || strip(line) || line
        q.items.push({ label, jobs: above, amount, hours, shared: true })
        continue
      }
    }
    if (previous && samePart) {
      subs.set(previous, (subs.get(previous) ?? 0) + (amount ?? 0))
      previous.hours ??= hours
      continue
    }
    if (amount === undefined && !hits.length && !upsell) continue
    q.items.push({ label: strip(line) || line, jobs: hits, amount, hours, upsell: upsell?.id })
  }
  for (const [item, sum] of subs) {
    if (sum <= 0) continue
    const headingIsTotal = item.amount !== undefined && Math.abs(item.amount - sum) < 1
    if (!headingIsTotal) item.amount = (item.amount ?? 0) + sum
  }
  return q
}

/** Jobs that could still share a line. A job that already has its own parts or labor does not. */
function jobsAbove(items: QuoteItem[], subs: Map<QuoteItem, number>): string[] {
  const ids: string[] = []
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!
    if (item.shared || subs.has(item)) break
    for (const id of item.jobs) if (!ids.includes(id)) ids.unshift(id)
  }
  return ids
}

export function fairRange(job: Job, area: Area, dealer: boolean): [number, number] {
  const { low, high, laborShare: s } = job.price
  const factor = (1 - s + s * AREAS[area]) * (dealer ? DEALER : 1)
  const round = (n: number) => Math.round(n / 5) * 5
  return [round(low * factor), round(high * factor)]
}

export type Verdict = 'far-above' | 'above' | 'fair' | 'below' | 'no-price' | 'unknown'

export interface Flag {
  level: 'ask' | 'note'
  text: string
  question?: string
  sources?: string[]
}

export interface CheckedItem extends QuoteItem {
  range?: [number, number]
  verdict: Verdict
  over: number
  flags: Flag[]
  /** Jobs above plus the shared lines, when this line is shared labor or parts. */
  combined?: number
}

export interface QuoteReport {
  items: CheckedItem[]
  flags: Flag[]
  sum: number
  over: number
  questions: string[]
  statedTotal?: number
}

function judge(amount: number | undefined, range: [number, number] | undefined): Verdict {
  if (!range) return 'unknown'
  if (amount === undefined) return 'no-price'
  if (amount > range[1] * 1.25) return 'far-above'
  if (amount > range[1]) return 'above'
  return amount < range[0] * 0.75 ? 'below' : 'fair'
}

const OVERLAPS: { jobs: string[]; why: string }[] = [
  { jobs: ['water-pump', 'thermostat', 'radiator', 'coolant-hoses', 'coolant-flange', 'coolant-flush'], why: 'drain and refill the coolant' },
  { jobs: ['spark-plugs', 'ignition-coils', 'valve-cover-gasket'], why: 'start by removing the ignition coils' },
  { jobs: ['front-pads', 'front-pads-rotors', 'brake-caliper'], why: 'start with the front wheels off' },
  { jobs: ['struts', 'control-arms', 'tie-rod', 'sway-bar-link'], why: 'take apart the same corner of the suspension' },
]

const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** Price the jobs and the shared lines as one total, so no single job is accused for labor that may belong elsewhere. */
function judgeShared(items: CheckedItem[], jobs: Map<string, Job>, area: Area, dealer: boolean) {
  for (let i = 0; i < items.length; i++) {
    if (!items[i]!.shared) continue
    const shared: number[] = []
    while (items[i]?.shared) shared.push(i++)
    i--
    const members: number[] = []
    for (let j = shared[0]! - 1; j >= 0 && !items[j]!.shared; j--) if (items[j]!.jobs.length) members.unshift(j)
    const group = [...members, ...shared].map((n) => items[n]!)
    const ids = [...new Set(group.flatMap((item) => item.jobs))]
    const matched = ids.flatMap((id) => jobs.get(id) ?? [])
    const range = matched.map((job) => fairRange(job, area, dealer)).reduce<[number, number]>((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0])
    const combined = group.reduce((sum, item) => sum + (item.amount ?? 0), 0)
    const verdict = judge(combined, range)
    const over = Math.max(0, combined - range[1])
    for (const n of members) {
      const item = items[n]!
      item.flags = item.flags.filter((f) => !f.text.includes('above the top') && !f.text.startsWith('Well below') && !f.text.includes('hours billed'))
      item.verdict = 'unknown'
      item.over = 0
      item.range = undefined
      item.flags.push({ level: 'note', text: 'Judged together with the shared labor.' })
    }
    const lead = items[shared[0]!]!
    lead.range = range
    lead.verdict = verdict
    lead.over = over
    lead.combined = combined
    lead.flags = lead.flags.filter((f) => f.level === 'note')
    if (over > 0)
      lead.flags.push({
        level: 'ask',
        text: `${usd(over)} above the top of the usual range for these jobs together.`,
        question: 'Can you split this labor across the jobs, with hours and the hourly rate for each?',
      })
    if (verdict === 'below')
      lead.flags.push({ level: 'note', text: 'Well below the usual range for these jobs together. Check that parts, fluid and tax are included.', question: 'Does this price include parts, fluids and warranty?' })
    const hours = shared.map((n) => items[n]!.hours).find((h) => h !== undefined)
    const bookHours = matched.reduce((h, job) => h + job.price.hours, 0)
    if (hours && hours > bookHours * 1.5 && hours - bookHours >= 1)
      lead.flags.push({ level: 'ask', text: `${hours} hours billed. ${bookHours.toFixed(1)} is typical for these jobs together.`, question: 'What book time are you using for this labor?' })
    for (const n of shared.slice(1)) {
      const extra = items[n]!
      extra.verdict = 'unknown'
      extra.over = 0
      extra.range = undefined
    }
  }
}

export function checkQuote(q: ParsedQuote, g: Garage, today: string, area: Area, dealer: boolean): QuoteReport {
  const jobs = jobsFor(g.vehicle)
  const outlooks = new Map(forecast(g, today).outlooks.map((o) => [o.job.id, o]))
  const faults = openFaults(g)
  const logged = faults.flatMap((f) => (f.code ? [f.code] : []))
  const explained = new Set(faults.flatMap((f) => [...f.jobs, ...(codes.get(f.code ?? '')?.causes ?? [])]))

  const items = q.items.map((item): CheckedItem => {
    const flags: Flag[] = []
    const upsell = upsells.find((u) => u.id === item.upsell)
    if (upsell) {
      flags.push({ level: 'ask', text: upsell.text, sources: upsell.sources, question: `Where does my owner's manual call for "${item.label}"?` })
      return { ...item, verdict: 'unknown', over: 0, flags }
    }
    const matched = item.jobs.flatMap((id) => jobs.get(id) ?? [])
    if (item.shared) {
      flags.push({ level: 'note', text: 'This line could belong to more than one job above it, so it is judged with those jobs.' })
      return { ...item, verdict: 'unknown', over: 0, flags }
    }
    if (!matched.length) {
      flags.push({ level: 'ask', text: 'This line does not name a job we can price.', question: `What exactly is included in "${item.label}"?` })
      return { ...item, verdict: 'unknown', over: 0, flags }
    }
    const range = matched.map((j) => fairRange(j, area, dealer)).reduce<[number, number]>((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0])
    const verdict = judge(item.amount, range)
    const over = item.amount !== undefined ? Math.max(0, item.amount - range[1]) : 0
    if (over > 0) flags.push({ level: 'ask', text: `${usd(over)} above the top of the usual range.`, question: `Can you split the ${item.label.toLowerCase()} price into parts, labor hours and hourly rate?` })
    if (verdict === 'below') flags.push({ level: 'note', text: 'Well below the usual range. Check that parts, fluid and tax are included.', question: `Does the ${item.label.toLowerCase()} price include parts, fluids and warranty?` })

    const bookHours = matched.reduce((h, j) => h + j.price.hours, 0)
    if (item.hours && item.hours > bookHours * 1.5 && item.hours - bookHours >= 1)
      flags.push({ level: 'ask', text: `${item.hours} hours billed. ${bookHours.toFixed(1)} is typical.`, question: `What book time are you using for the ${item.label.toLowerCase()}?` })

    for (const job of matched) {
      if (job.system === 'Maintenance') continue
      const done = lastReplaced(g, job.id, jobs)
      const outlook = outlooks.get(job.id)
      if (done) {
        const years = (toDay(today) - toDay(done.date)) / YEAR_DAYS
        const nextYear = outlook?.curve[12]
        if (years < 2 || (nextYear !== undefined && nextYear < 0.1))
          flags.push({
            level: 'ask',
            text: `Your records show the ${job.name.toLowerCase()} was replaced on ${niceDate(done.date)}.`,
            question: `My ${job.name.toLowerCase()} was replaced on ${niceDate(done.date)}. What did you test to show it failed again${years < 3 ? ', and is the old part under warranty' : ''}?`,
          })
      }
      if (logged.length && explained.size && !explained.has(job.id) && !(job.covers ?? []).some((c) => explained.has(c)))
        flags.push({ level: 'ask', text: `Not a listed cause of ${list(logged)}, the open code on your car.`, question: `How does the ${job.name.toLowerCase()} relate to ${list(logged)}?` })
    }
    return { ...item, range, verdict, over, flags }
  })

  judgeShared(items, jobs, area, dealer)

  const flags: Flag[] = []
  const sum = items.reduce((s, i) => s + (i.amount ?? 0), 0) + q.tax + q.fees - q.discount
  const everyPriced = items.every((i) => i.amount !== undefined)
  if (q.statedTotal !== undefined && everyPriced && Math.abs(q.statedTotal - sum) > 1)
    flags.push({ level: 'ask', text: `The lines add up to ${usd(sum)}. The quote says ${usd(q.statedTotal)}.`, question: `The lines add up to ${usd(sum)}, but the total is ${usd(q.statedTotal)}. What makes up the difference?` })
  const work = items.reduce((s, i) => s + (i.amount ?? 0), 0)
  if (work > 0 && q.fees / work > 0.1)
    flags.push({ level: 'ask', text: `Supplies and fees are ${Math.round((q.fees / work) * 100)}% of the work.`, question: 'What do the shop supplies and fees cover?' })
  const quoted = new Set(items.filter((i) => i.amount !== undefined).flatMap((i) => i.jobs))
  const separate = (ids: string[]) => new Set(items.filter((i) => i.amount !== undefined && i.jobs.some((j) => ids.includes(j)))).size > 1
  for (const o of OVERLAPS) {
    const both = o.jobs.filter((id) => quoted.has(id))
    if (both.length < 2 || !separate(o.jobs)) continue
    const names = list(both.map((id) => jobs.get(id)?.name.toLowerCase() ?? id))
    flags.push({ level: 'ask', text: `The ${names} jobs ${both.length === 2 ? 'both' : 'all'} ${o.why}. You should not pay for that step twice.`, question: `The ${names} share labor. What is the combined labor time?` })
  }
  for (const o of outlooks.values()) {
    if (o.reported && items.length && !quoted.has(o.job.id) && !items.some((i) => i.jobs.includes(o.job.id)))
      flags.push({ level: 'ask', text: `You reported a broken ${o.job.name.toLowerCase()}. This quote does not mention it.`, question: `Does this price fix the broken ${o.job.name.toLowerCase()}?` })
  }

  const questions = [...items.flatMap((i) => i.flags), ...flags].flatMap((f) => (f.question ? [f.question] : []))
  if (items.length) questions.push('Can I see or keep the old parts?')
  return { items, flags, sum, over: items.reduce((s, i) => s + i.over, 0), questions: [...new Set(questions)], statedTotal: q.statedTotal }
}
