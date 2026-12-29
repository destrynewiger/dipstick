import { toDay, validIso } from './dates'
import { matchJobs } from './match'
import type { CarRecord, Job } from './types'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DATE_PATTERNS: [RegExp, (m: RegExpMatchArray) => string | undefined][] = [
  [/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, (m) => validIso(+m[1]!, +m[2]!, +m[3]!)],
  [/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/, (m) => validIso(fullYear(m[3]!), +m[1]!, +m[2]!)],
  [
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/i,
    (m) => validIso(+m[3]!, MONTHS.indexOf(m[1]!.toLowerCase()) + 1, +m[2]!),
  ],
]

const fullYear = (y: string) => (y.length === 4 ? +y : +y > 70 ? 1900 + +y : 2000 + +y)
const num = (s: string) => Number(s.replace(/,/g, ''))

export function findDate(text: string): { iso: string; raw: string } | undefined {
  for (const [re, read] of DATE_PATTERNS) {
    const m = text.match(re)
    const iso = m && read(m)
    if (iso) return { iso, raw: m[0] }
  }
  return undefined
}

export function findMiles(text: string): number | undefined {
  const noMoney = text.replace(/\$\s*[\d,]+(\.\d+)?/g, ' ')
  const m =
    noMoney.match(/\b(\d{1,3}(?:,\d{3})+|\d{3,6})\s*(?:mi|miles)\b/i) ??
    noMoney.match(/\b(?:odometer|mileage)\D{0,12}(\d{1,3}(?:,\d{3})+|\d{3,6})\b/i) ??
    noMoney.match(/\b(\d{1,3},\d{3})\b/)
  return m ? num(m[1]!) : undefined
}

export function findCost(text: string): number | undefined {
  const all = [...text.matchAll(/\$\s*(\d[\d,]*(?:\.\d{1,2})?)/g)].map((m) => num(m[1]!))
  return all.length ? Math.max(...all) : undefined
}

export const findVin = (text: string) => text.toUpperCase().match(/\b(?=[A-Z0-9]*\d)[A-HJ-NPR-Z0-9]{17}\b/)?.[0]

type Action = 'replaced' | 'advised' | 'checked'

function actionIn(clause: string): Action | undefined {
  if (/\b(recommend|advis|declin|need|due|suggest|not replaced|soon)/i.test(clause)) return 'advised'
  if (/\b(replac|install|renew|changed|swapped|fitted|new|performed|serviced|r&r|flush)/i.test(clause)) return 'replaced'
  if (/\b(inspect|check|test|ok\b|good|measured)/i.test(clause)) return 'checked'
  return undefined
}

/** Parts the text says were replaced. Parts that were only checked or advised do not count. */
export function replacedJobs(text: string, jobs: Map<string, Job>, paid: boolean): string[] {
  const clauses = text.split(/[\n;•·|]|,(?!\d{3})| [-–] |\. (?=[A-Z])/).filter((c) => c.trim())
  const actions = clauses.map(actionIn)
  const found = new Set<string>()
  clauses.forEach((clause, i) => {
    const hits = matchJobs(clause, jobs)
    if (!hits.length) return
    const action = actions[i] ?? actions.slice(i + 1).find(Boolean) ?? actions.slice(0, i).reverse().find(Boolean)
    if (action === 'replaced' || (!action && paid)) hits.forEach((id) => found.add(id))
    // Maintenance items are the service itself, so naming one is enough.
    else if (!action) hits.filter((id) => jobs.get(id)?.system === 'Maintenance').forEach((id) => found.add(id))
  })
  return [...found]
}

function zoneIn(text: string): CarRecord['zone'] {
  if (/\b(rear|behind|back)\b/i.test(text)) return 'rear'
  if (/\b(front|head-on)\b/i.test(text)) return 'front'
  if (/\b(side|door|left|right)\b/i.test(text)) return 'side'
  return undefined
}

let counter = 0
export const newId = () => `r${Date.now().toString(36)}${(counter++).toString(36)}`

function build(date: string, text: string, jobs: Map<string, Job>, miles = findMiles(text), cost = findCost(text)): CarRecord {
  const clean = text
    .replace(/^\s*[\d,]+ ?(mi|miles)?\b/i, (m) => (miles !== undefined && num(m.replace(/[^\d,]/g, '')) === miles ? '' : m))
    .replace(/^\s*date:?\s*$/im, '')
    .replace(/\s*\n\s*/g, '; ').replace(/\s+/g, ' ').replace(/^[\s,;:|–-]+|[\s,;:|–-]+$/g, '')
  const crash = /\b(accident|collision|crash|airbags? deployed|damage reported|structural damage)\b/i.test(text) && !/\bno (accident|collision|damage|structural)/i.test(text)
  const base = { id: newId(), date, miles, cost, text: clean || 'Odometer reading' }
  if (crash) return { ...base, kind: 'accident', jobs: [], zone: zoneIn(text) }
  const found = replacedJobs(text, jobs, cost !== undefined)
  const service = found.length > 0 || /service|maintenance|repair|inspect|replac|check|install/i.test(text)
  return { ...base, kind: service ? 'service' : 'odometer', jobs: found }
}

function csvRow(line: string, sep: string): string[] {
  const out: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (ch === '"' && quoted && line[i + 1] === '"') {
      cell += '"'
      i++
    } else if (ch === '"') quoted = !quoted
    else if (ch === sep && !quoted) {
      out.push(cell.trim())
      cell = ''
    } else cell += ch
  }
  return [...out, cell.trim()]
}

function parseCsv(lines: string[], jobs: Map<string, Job>): CarRecord[] | undefined {
  const sep = lines[0]?.includes('\t') ? '\t' : ','
  const head = csvRow(lines[0] ?? '', sep).map((h) => h.toLowerCase())
  const col = (re: RegExp) => head.findIndex((h) => re.test(h))
  const date = col(/^(service )?date/)
  const text = col(/desc|service(?! date)|work|note|detail|repair/)
  if (date < 0 || text < 0 || head.length < 2) return undefined
  const miles = col(/mile|odo/)
  const cost = col(/cost|amount|total|price|paid/)
  const read = (s: string | undefined) => {
    const n = Number((s ?? '').replace(/[^\d.]/g, ''))
    return n > 0 ? n : undefined
  }
  return lines.slice(1).flatMap((line) => {
    const cells = csvRow(line, sep)
    const iso = findDate(cells[date] ?? '')?.iso
    return iso ? [build(iso, cells[text] ?? '', jobs, read(cells[miles]), read(cells[cost]))] : []
  })
}

export interface ImportResult {
  records: CarRecord[]
  vin?: string
  /** Lines with text that could not be tied to a date. */
  skipped: number
}

export function importText(raw: string, jobs: Map<string, Job>): ImportResult {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const vin = findVin(raw)
  const csv = parseCsv(lines, jobs)
  if (csv) return { records: csv, vin, skipped: lines.length - 1 - csv.length }
  const groups: { iso: string; text: string }[] = []
  let skipped = 0
  for (const line of lines) {
    const d = findDate(line)
    const current = groups[groups.length - 1]
    // A report header date is when the report was printed, not a visit.
    if (d && /\b(report run date|report date|date of (this )?report)\b/i.test(line)) continue
    if (d) groups.push({ iso: d.iso, text: line.replace(d.raw, ' ') })
    else if (current) current.text += `\n${line}`
    else skipped++
  }
  const records = groups.map((g) => build(g.iso, g.text, jobs)).sort((a, b) => toDay(a.date) - toDay(b.date))
  return { records, vin, skipped }
}

export const recordKey = (r: CarRecord) => `${r.date}|${r.kind}|${r.text.toLowerCase().slice(0, 60)}`
