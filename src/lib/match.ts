import type { Job } from './types'

const cache = new Map<string, RegExp>()
const rx = (p: string) => {
  let r = cache.get(p)
  if (!r) cache.set(p, (r = new RegExp(p, 'i')))
  return r
}

export const matchesAny = (text: string, patterns: string[]) => patterns.some((p) => rx(p).test(text))

export function matchJobs(text: string, jobs: Map<string, Job>): string[] {
  const hits = [...jobs.values()].filter((j) => matchesAny(text, j.match))
  const dropped = new Set(hits.flatMap((j) => [...(j.covers ?? []), ...(j.beats ?? [])]))
  return hits.filter((j) => !dropped.has(j.id)).map((j) => j.id)
}
