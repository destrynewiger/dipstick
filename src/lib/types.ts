export type Severity = 'safety' | 'engine' | 'strands' | 'nuisance'

export interface Price {
  low: number
  high: number
  hours: number
  laborShare: number
  sources: string[]
  unit?: string
  note?: string
}

export interface Life {
  /** 20th and 80th percentile of life, in miles. */
  miles?: [number, number]
  /** 20th and 80th percentile of life, in years. */
  years?: [number, number]
  basis: 'published' | 'median'
  sources: string[]
}

export interface Job {
  id: string
  name: string
  system: string
  price: Price
  match: string[]
  life?: Life
  pos?: [number, number]
  severity?: Severity
  ifIgnored?: string
  check?: string
  covers?: string[]
  beats?: string[]
  knownFault?: { text: string; sources: string[] }
}

export interface Pack {
  id: string
  name: string
  applies: { make: string; model: string; years: [number, number]; notEngine?: string }
  jobs: Job[]
}

export interface Source {
  title: string
  url: string
  retrieved: string
}

export interface FaultCode {
  code: string
  title: string
  urgency: 'stop' | 'soon' | 'watch'
  first: string
  causes: string[]
  sources?: string[]
}

export interface Upsell {
  id: string
  name: string
  match: string[]
  text: string
  sources: string[]
}

export type RecordKind = 'service' | 'fault' | 'accident' | 'odometer'

export interface CarRecord {
  id: string
  kind: RecordKind
  date: string
  miles?: number
  text: string
  cost?: number
  /** Parts replaced (service) or parts found broken (fault). */
  jobs: string[]
  code?: string
  zone?: 'front' | 'rear' | 'side'
}

export interface Vehicle {
  year: number
  make: string
  model: string
  engine: string
  vin: string
  miles: number
  milesDate: string
  milesPerYear?: number
  original: string[]
}

export interface Garage {
  version: 1
  sample: boolean
  vehicle: Vehicle
  records: CarRecord[]
}
