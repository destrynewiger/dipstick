import { sampleGarage } from './sample'
import type { CarRecord, Garage } from './types'

const KEY = 'dipstick.garage.v1'

const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isIso = (v: unknown): v is string => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const optional = (v: unknown, test: (x: unknown) => boolean) => v === undefined || test(v)
const strings = (v: unknown) => Array.isArray(v) && v.every(isStr)

function isRecord(r: unknown): r is CarRecord {
  return (
    isObj(r) &&
    isStr(r.id) &&
    isIso(r.date) &&
    isStr(r.text) &&
    strings(r.jobs) &&
    ['service', 'fault', 'accident', 'odometer'].includes(r.kind as string) &&
    optional(r.miles, isNum) &&
    optional(r.cost, isNum) &&
    optional(r.code, isStr) &&
    optional(r.zone, (z) => ['front', 'rear', 'side'].includes(z as string))
  )
}

/** A saved car still needs a year, make and model before the forecast can run. */
export function needsSetup(g: Garage): boolean {
  const v = g.vehicle
  return !g.sample && (v.year < 1950 || !v.make.trim() || !v.model.trim())
}

export function readGarage(json: string): Garage | undefined {
  try {
    const g: unknown = JSON.parse(json)
    if (!isObj(g) || g.version !== 1 || !isObj(g.vehicle) || !Array.isArray(g.records)) return undefined
    const v = g.vehicle
    const okVehicle =
      isNum(v.year) && isStr(v.make) && isStr(v.model) && isStr(v.engine) && isStr(v.vin) && isNum(v.miles) && isIso(v.milesDate) && strings(v.original) && optional(v.milesPerYear, isNum)
    return okVehicle && g.records.every(isRecord) ? (g as unknown as Garage) : undefined
  } catch {
    return undefined
  }
}

export function loadGarage(): Garage {
  try {
    return readGarage(localStorage.getItem(KEY) ?? '') ?? sampleGarage
  } catch {
    return sampleGarage
  }
}

export function saveGarage(g: Garage): boolean {
  try {
    if (g.sample) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(g))
    return true
  } catch {
    return false
  }
}
