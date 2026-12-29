import { describe, expect, it } from 'vitest'
import { explainCode, findCodes } from '../src/lib/codes'
import { baseJobs, codes, jobsFor, packFor, packs, sources, upsells } from '../src/lib/data'
import { curveFor, expectedCost, forecast, hazard, odometer, openFaults, survival } from '../src/lib/forecast'
import { importText } from '../src/lib/importRecords'
import { matchJobs } from '../src/lib/match'
import { checkQuote, parseQuote } from '../src/lib/quote'
import { sampleGarage, sampleQuote } from '../src/lib/sample'
import { needsSetup, readGarage } from '../src/lib/store'
import { miles, usd } from '../src/ui/bits'
import type { Garage, Life } from '../src/lib/types'
import blankCar from '../car-template/garage.json'

const TODAY = '2026-12-29'
const bmw = sampleGarage.vehicle
const jobs = jobsFor(bmw)
const generic = jobsFor({ ...bmw, make: 'Honda', model: 'Civic' })
const garage = (over: Partial<Garage> = {}): Garage => ({ ...sampleGarage, ...over })

describe('data packs', () => {
  const all = [...baseJobs, ...packs.flatMap((p) => p.jobs)]
  it('has sane prices, lives and patterns, all with sources', () => {
    for (const j of all) {
      expect(j.price.low, j.id).toBeLessThan(j.price.high)
      expect(j.price.laborShare, j.id).toBeGreaterThan(0)
      expect(j.price.laborShare, j.id).toBeLessThan(1)
      expect(j.price.sources.length, j.id).toBeGreaterThan(0)
      for (const s of [...j.price.sources, ...(j.life?.sources ?? []), ...(j.knownFault?.sources ?? [])]) expect(sources[s], `${j.id}:${s}`).toBeDefined()
      for (const r of [j.life?.miles, j.life?.years]) if (r) expect(r[0], j.id).toBeLessThan(r[1])
      for (const p of j.match) expect(() => new RegExp(p, 'i')).not.toThrow()
      if (j.life) expect(j.pos && j.check && j.ifIgnored && j.severity, j.id).toBeTruthy()
    }
  })
  it('has unique ids and no dangling references', () => {
    expect(new Set(baseJobs.map((j) => j.id)).size).toBe(baseJobs.length)
    for (const c of codes.values()) for (const id of c.causes) expect(jobs.has(id), `${c.code}:${id}`).toBe(true)
    for (const u of upsells) for (const s of u.sources) expect(sources[s]).toBeDefined()
  })
  it('matches every job by its own name', () => {
    for (const j of jobs.values()) expect(matchJobs(j.name, jobs), j.name).toContain(j.id)
  })
  it('picks the engine pack only for cars it covers', () => {
    expect(packFor(bmw)?.id).toBe('bmw-n52')
    expect(packFor({ ...bmw, model: '335i' })).toBeUndefined()
    expect(packFor({ ...bmw, year: 2013 })).toBeUndefined()
    expect(packFor({ ...bmw, engine: 'N54' })).toBeUndefined()
  })
})

describe('forecast', () => {
  const life: Life = { miles: [60_000, 120_000], basis: 'published', sources: [] }
  it('fits 20% and 80% failed at the ends of the range', () => {
    expect(1 - Math.exp(-hazard([60, 120], 60))).toBeCloseTo(0.2)
    expect(1 - Math.exp(-hazard([60, 120], 120))).toBeCloseTo(0.8)
    expect(survival(life, 0, 0)).toBe(1)
  })
  it('gives curves that start at zero, never fall and stay below one', () => {
    for (const basis of ['record', 'original', 'unknown'] as const)
      for (const miles of [0, 50_000, 150_000, 400_000]) {
        const c = curveFor(life, basis, miles, 10, 12_000)
        expect(c[0]).toBeCloseTo(0)
        c.forEach((p, i) => {
          expect(p).toBeGreaterThanOrEqual((c[i - 1] ?? 0) - 1e-9)
          expect(p).toBeLessThanOrEqual(1)
        })
      }
  })
  it('lowers the odds after a replacement', () => {
    const before = forecast(garage({ records: [] }), TODAY).outlooks.find((o) => o.job.id === 'water-pump')!
    const fresh = forecast(garage({ records: [{ id: 'x', kind: 'service', date: '2026-11-01', miles: 150_000, text: '', jobs: ['water-pump'] }] }), TODAY)
    expect(before.basis).toBe('unknown')
    expect(fresh.outlooks.find((o) => o.job.id === 'water-pump')!.curve[12]).toBeLessThan(before.curve[12]!)
  })
  it('counts pads and rotors as new pads', () => {
    expect(forecast(sampleGarage, TODAY).outlooks.find((o) => o.job.id === 'front-pads')!.replaced?.miles).toBe(82_410)
  })
  it('puts reported faults first and clears them once repaired', () => {
    expect(forecast(sampleGarage, TODAY).outlooks[0]!.job.id).toBe('coolant-flange')
    const fixed = garage({ records: [...sampleGarage.records, { id: 'f', kind: 'service', date: '2026-12-28', text: '', jobs: ['coolant-flange'] }] })
    expect(openFaults(fixed)).toHaveLength(0)
  })
  it('works out miles per year from readings and ignores rollbacks', () => {
    const odo = odometer(sampleGarage, TODAY)
    expect(odo.rate).toBeGreaterThan(5_000)
    expect(odo.rate).toBeLessThan(8_000)
    expect(odo.at('2019-06-11')).toBeCloseTo(99_300)
    const bad = garage({ records: [...sampleGarage.records, { id: 'b', kind: 'odometer', date: '2024-01-01', miles: 5, text: '', jobs: [] }] })
    expect(odometer(bad, TODAY).rate).toBeCloseTo(odo.rate)
  })
})

describe('importing records', () => {
  it('reads report-style text', () => {
    const r = importText(
      `VIN WBAVA33597KX12345
05/12/2019 62,331 mi  Main St Auto
Water pump replaced
Brakes checked
11/03/2020 Accident reported, rear impact
Mar 4, 2021 71,020 miles Oil and filter changed, battery tested, recommended front brake pads $89.95`,
      jobs,
    )
    expect(r.vin).toBe('WBAVA33597KX12345')
    expect(r.records.map((x) => x.kind)).toEqual(['service', 'accident', 'service'])
    expect(r.records[0]).toMatchObject({ date: '2019-05-12', miles: 62_331, jobs: ['water-pump'] })
    expect(r.records[1]!.zone).toBe('rear')
    expect(r.records[2]).toMatchObject({ date: '2021-03-04', miles: 71_020, cost: 89.95, jobs: ['oil-change'] })
  })
  it('reads a CSV with quoted cells', () => {
    const r = importText('Date,Mileage,Description,Cost\n2022-01-05,"80,100","Alternator replaced, belt checked",$512.00\nbad,1,x,2', generic)
    expect(r.records).toHaveLength(1)
    expect(r.skipped).toBe(1)
    expect(r.records[0]).toMatchObject({ miles: 80_100, cost: 512, jobs: ['alternator'] })
  })
  it('does not treat "no accident" as an accident or accept an impossible date', () => {
    expect(importText('01/02/2020 No accidents reported', jobs).records[0]!.kind).not.toBe('accident')
    expect(importText('02/31/2020 thing', jobs).records).toHaveLength(0)
  })
  it('credits parts listed before the verb', () => {
    expect(importText('2020-01-02 Water pump, thermostat and serpentine belt replaced', jobs).records[0]!.jobs.sort()).toEqual(['serpentine-belt', 'thermostat', 'water-pump'])
  })
  it('skips a report header date', () => {
    const r = importText('CARFAX Vehicle History Report\nReport run date: 12/29/2026\n05/12/2019 62,331 mi Water pump replaced', jobs)
    expect(r.records).toHaveLength(1)
    expect(r.records[0]).toMatchObject({ date: '2019-05-12', jobs: ['water-pump'] })
  })
})

describe('plain descriptions', () => {
  it('finds the N52 outlet flange however the owner words it', () => {
    const jobs = jobsFor(sampleGarage.vehicle)
    for (const text of ['Coolant hose outlet broken at the cylinder head', 'coolant neck snapped', 'hose broke off the front of the head'])
      expect(matchJobs(text, jobs)).toEqual(['coolant-flange'])
    expect(matchJobs('radiator hose leaking', jobs)).toEqual(['coolant-hoses'])
  })

  it('does not repeat the date and mileage in the record text', () => {
    const { records } = importText('04/11/2016 71,204 mi Battery replaced', jobsFor(sampleGarage.vehicle))
    expect(records[0]).toMatchObject({ miles: 71204, text: 'Battery replaced' })
  })
})

describe('codes', () => {
  it('finds codes and repairs common misreads', () => {
    expect(findCodes('Pending: p0420, PO3O2 and 2E82')).toEqual(['P0420', 'P0302', '2E82'])
    expect(findCodes('BRAKE PADS COLD BLADE CABLE')).toEqual([])
  })
  it('reads PO3OO as P0300 and ignores ordinary words', () => {
    expect(findCodes('PO3OO')).toEqual(['P0300'])
    expect(findCodes('COILS CODES BOOST POOLS CLASS')).toEqual([])
  })
  it('describes codes it has no entry for without guessing', () => {
    expect(explainCode('P0399')).toMatchObject({ known: false, area: 'ignition or misfire', makerSpecific: false })
    expect(explainCode('P1234')).toMatchObject({ known: false, makerSpecific: true })
  })
})

describe('quotes', () => {
  const check = (text: string, g = sampleGarage) => checkQuote(parseQuote(text, jobsFor(g.vehicle)), g, TODAY, 'typical', false)
  it('groups parts and labor under their heading', () => {
    const q = parseQuote(sampleQuote, jobs)
    expect(q.items.map((i) => i.amount)).toEqual([1907.5, 640, 289, 189])
    expect(q.items[0]!.hours).toBe(5.5)
    expect(q).toMatchObject({ tax: 142, fees: 68, statedTotal: 3335.5 })
  })
  it('does not count a heading price twice', () => {
    expect(parseQuote('Alternator $500\nParts $300\nLabor $200', jobs).items[0]!.amount).toBe(500)
  })
  it('judges shared labor with the jobs above it, not the last job alone', () => {
    const text = 'Replace water pump $1,150.00\nCoolant flange parts $95.00\nLabor 3.0 hrs @ $210/hr $630.00'
    const q = parseQuote(text, jobs)
    expect(q.items.find((i) => i.jobs.includes('coolant-flange') && !i.shared)?.amount).toBe(95)
    const shared = q.items.find((i) => i.shared)
    expect(shared).toMatchObject({ amount: 630, hours: 3 })
    expect(shared?.jobs.slice().sort()).toEqual(['coolant-flange', 'water-pump'])
    const r = check(text, garage({ records: [] }))
    const flange = r.items.find((i) => i.label === 'Coolant flange parts')!
    expect(flange.verdict).not.toBe('far-above')
    expect(flange.flags.map((f) => f.text).join(' ')).not.toMatch(/above the top/)
    const line = r.items.find((i) => i.shared)!
    expect(line.combined).toBe(1875)
    expect(line.verdict).toBe('fair')
    expect(parseQuote('Replace water pump $1,150.00\nLabor $630.00', jobs).items).toHaveLength(1)
    expect(parseQuote('Replace water pump $1,150.00\nLabor $630.00', jobs).items[0]!.amount).toBe(1780)
  })
  it('keeps parts and labor with the job they sit under', () => {
    const text = 'Water pump replacement\nParts 890.00\nLabor 600.00\nThermostat replacement\nParts 120.00\nLabor 250.00\nTotal 1860.00'
    const q = parseQuote(text, jobs)
    expect(q.items.map((i) => i.amount)).toEqual([1490, 370])
    expect(q.items.some((i) => i.shared)).toBe(false)
    const r = check(text, garage({ records: [] }))
    expect(r.items.map((i) => [i.amount, i.verdict])).toEqual([[1490, 'above'], [370, 'fair']])
  })
  it('does not add itemized lines again when the heading already has the total', () => {
    const text = 'Water pump $1,490.00\nParts 890.00\nLabor 600.00\nThermostat $370.00\nParts 120.00\nLabor 250.00\nTotal 1860.00'
    const q = parseQuote(text, jobs)
    expect(q.items.map((i) => i.amount)).toEqual([1490, 370])
    expect(q.items.some((i) => i.shared)).toBe(false)
    expect(check(text, garage({ records: [] })).items.map((i) => [i.amount, i.verdict])).toEqual([[1490, 'above'], [370, 'fair']])
  })
  it('flags price, upsell, overlap and the missing repair', () => {
    const r = check(sampleQuote)
    expect(r.items[0]!.verdict).toBe('far-above')
    expect(r.items[3]!.flags[0]!.sources).toContain('gm')
    const text = r.flags.map((f) => f.text).join(' ')
    expect(text).toMatch(/coolant/)
    expect(text).toMatch(/does not mention it/)
    expect(r.over).toBeGreaterThan(500)
    expect(text).toContain('The lines add up to $3,236. The quote says $3,336.')
  })
  it('catches bad arithmetic', () => {
    expect(check('Alternator $500\nTotal $650').flags[0]!.text).toContain('$500')
  })
  it('flags repeat work and jobs unrelated to the code', () => {
    const g = garage({ records: [
      { id: 'a', kind: 'service', date: '2026-02-01', miles: 146_000, text: '', jobs: ['alternator'] },
      { id: 'b', kind: 'fault', date: '2026-12-01', text: '', jobs: [], code: 'P0420' },
    ] })
    const text = check('Alternator $450', g).items[0]!.flags.map((f) => f.text).join(' ')
    expect(text).toContain('Feb 1, 2026')
    expect(text).toContain('P0420')
    expect(check('Oxygen sensor $250', g).items[0]!.flags).toHaveLength(0)
  })
  it('leaves a fair quote alone', () => {
    const r = check('Alternator $450\nTotal $450', garage({ records: [] }))
    expect(r.items[0]).toMatchObject({ verdict: 'fair', flags: [] })
    expect(r.flags).toHaveLength(0)
  })
  it('explains a claim that has no price yet', () => {
    expect(check('You need a new alternator').items[0]).toMatchObject({ jobs: ['alternator'], verdict: 'no-price' })
  })
})

describe('a blank car file', () => {
  it('needs setup and does not produce a NaN forecast', () => {
    const blank = readGarage(JSON.stringify(blankCar))!
    expect(needsSetup(blank)).toBe(true)
    expect(needsSetup(sampleGarage)).toBe(false)
    const result = forecast(blank, TODAY)
    expect(Number.isFinite(result.odo.miles)).toBe(true)
    expect(Number.isFinite(expectedCost(result.outlooks, 12))).toBe(true)
  })
})

describe('display numbers', () => {
  it('never prints NaN', () => {
    expect(usd(Number.NaN)).not.toMatch(/NaN/)
    expect(miles(Number.NaN)).not.toMatch(/NaN/)
  })
})

describe('saved files', () => {
  it('round-trips a garage and rejects anything else', () => {
    expect(readGarage(JSON.stringify(sampleGarage))).toEqual(sampleGarage)
    expect(readGarage('{"version":1}')).toBeUndefined()
    expect(readGarage('nope')).toBeUndefined()
  })
})
