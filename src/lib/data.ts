import bmwN52 from '../data/bmw-n52.json'
import codesJson from '../data/codes.json'
import jobsJson from '../data/jobs.json'
import sourcesJson from '../data/sources.json'
import upsellsJson from '../data/upsells.json'
import type { FaultCode, Job, Pack, Source, Upsell, Vehicle } from './types'

export const baseJobs = jobsJson as unknown as Job[]
export const packs = [bmwN52] as unknown as Pack[]
export const sources = sourcesJson as Record<string, Source>
export const upsells = upsellsJson as Upsell[]
export const codes = new Map((codesJson as FaultCode[]).map((c) => [c.code, c]))

export function packFor(v: Pick<Vehicle, 'year' | 'make' | 'model' | 'engine'>): Pack | undefined {
  return packs.find(({ applies: a }) => {
    const engineRuledOut = a.notEngine && new RegExp(a.notEngine, 'i').test(v.engine)
    return (
      !engineRuledOut &&
      new RegExp(a.make, 'i').test(v.make.trim()) &&
      new RegExp(a.model, 'i').test(v.model.trim()) &&
      v.year >= a.years[0] &&
      v.year <= a.years[1]
    )
  })
}

export function jobsFor(v: Pick<Vehicle, 'year' | 'make' | 'model' | 'engine'>): Map<string, Job> {
  const jobs = new Map(baseJobs.map((j) => [j.id, j]))
  for (const j of packFor(v)?.jobs ?? []) jobs.set(j.id, j)
  return jobs
}
