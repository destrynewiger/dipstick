/** Checks a garage file and explains each problem in plain words. */

const KINDS = ['service', 'fault', 'accident', 'odometer']
const ZONES = ['front', 'rear', 'side']

const isStr = (v) => typeof v === 'string'
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const isIso = (v) => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

export function explainGarage(text) {
  const errors = []
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return ['The car file is not readable JSON. A missing comma or quote is the usual cause.']
  }
  if (!isObj(data)) return ['The car file must be one JSON object.']
  if (data.version !== 1) errors.push('The car file must say "version": 1.')
  if (typeof data.sample !== 'boolean') errors.push('The car file must say whether it is a sample, as true or false.')
  if (!isObj(data.vehicle)) errors.push('The car details are missing. Add a "vehicle" object.')
  else {
    const v = data.vehicle
    if (!isNum(v.year) || v.year < 1950) errors.push('The year is missing or not a real model year.')
    if (!isStr(v.make) || !v.make.trim()) errors.push('The make is blank.')
    if (!isStr(v.model) || !v.model.trim()) errors.push('The model is blank.')
    if (!isStr(v.engine)) errors.push('The engine must be text. Use an empty string if you do not know it.')
    if (!isStr(v.vin)) errors.push('The VIN must be text. Use an empty string if you do not want to store it.')
    if (!isNum(v.miles) || v.miles < 0) errors.push('Miles today must be a number, zero or more.')
    if (!isIso(v.milesDate)) errors.push('The date of the mileage must look like 2026-12-29.')
    if (!Array.isArray(v.original) || !v.original.every(isStr)) errors.push('The list of original parts must be a list of part ids.')
    if (v.milesPerYear !== undefined && !isNum(v.milesPerYear)) errors.push('Miles per year must be a number when it is filled in.')
  }
  if (!Array.isArray(data.records)) errors.push('The history must be a list of records.')
  else {
    data.records.forEach((r, i) => {
      const n = i + 1
      if (!isObj(r)) {
        errors.push(`Record ${n} is not an object.`)
        return
      }
      if (!isStr(r.id) || !r.id) errors.push(`Record ${n} needs an id.`)
      if (!isIso(r.date)) errors.push(`Record ${n} needs a date like 2026-12-29.`)
      if (!isStr(r.text)) errors.push(`Record ${n} needs a text description.`)
      if (!Array.isArray(r.jobs) || !r.jobs.every(isStr)) errors.push(`Record ${n} needs a jobs list. Use an empty list if no part is named.`)
      if (!KINDS.includes(r.kind)) errors.push(`Record ${n} must be a service, fault, accident or odometer reading.`)
      if (r.miles !== undefined && !isNum(r.miles)) errors.push(`Record ${n} has miles that are not a number.`)
      if (r.cost !== undefined && !isNum(r.cost)) errors.push(`Record ${n} has a cost that is not a number.`)
      if (r.code !== undefined && !isStr(r.code)) errors.push(`Record ${n} has a fault code that is not text.`)
      if (r.zone !== undefined && !ZONES.includes(r.zone)) errors.push(`Record ${n} has a damage area that is not front, rear or side.`)
    })
  }
  return errors
}
