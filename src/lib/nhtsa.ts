export interface Decoded {
  year: number
  make: string
  model: string
  engine: string
}

export interface Recall {
  campaign: string
  component: string
  summary: string
}

async function getJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`NHTSA answered ${res.status}`)
  return (await res.json()) as Record<string, unknown>
}

export async function decodeVin(vin: string): Promise<Decoded> {
  const data = await getJson(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`)
  const r = (data.Results as Record<string, string>[] | undefined)?.[0]
  if (!r?.Make || !r.ModelYear) throw new Error('NHTSA has no match for this VIN')
  const engine = [r.EngineModel, r.DisplacementL && `${Number(r.DisplacementL).toFixed(1)}L`].filter(Boolean).join(' ')
  return { year: Number(r.ModelYear), make: r.Make, model: r.Model ?? '', engine }
}

export async function findRecalls(year: number, make: string, model: string): Promise<Recall[]> {
  const q = new URLSearchParams({ make, model, modelYear: String(year) })
  const data = await getJson(`https://api.nhtsa.gov/recalls/recallsByVehicle?${q}`)
  return ((data.results as Record<string, string>[] | undefined) ?? []).map((r) => ({
    campaign: r.NHTSACampaignNumber ?? '',
    component: r.Component ?? '',
    summary: r.Summary ?? '',
  }))
}
