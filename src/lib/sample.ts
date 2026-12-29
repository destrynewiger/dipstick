import type { Garage } from './types'

/** Invented history on a real model, so every screen has something to show. */
export const sampleGarage: Garage = {
  version: 1,
  sample: true,
  vehicle: { year: 2008, make: 'BMW', model: '328i', engine: 'N52', vin: '', miles: 151_900, milesDate: '2026-12-20', original: [] },
  records: [
    { id: 's1', kind: 'service', date: '2017-03-14', miles: 82_410, text: 'Front brake pads and rotors replaced', cost: 465, jobs: ['front-pads-rotors'] },
    { id: 's2', kind: 'accident', date: '2018-11-02', miles: 94_800, text: 'Minor front collision, bumper repaired', jobs: [], zone: 'front' },
    { id: 's3', kind: 'service', date: '2019-06-11', miles: 99_300, text: 'Water pump and thermostat replaced', cost: 1_240, jobs: ['water-pump', 'thermostat'] },
    { id: 's4', kind: 'service', date: '2021-10-05', miles: 118_400, text: 'Spark plugs replaced', cost: 310, jobs: ['spark-plugs'] },
    { id: 's5', kind: 'service', date: '2023-05-19', miles: 129_700, text: 'Battery replaced', cost: 340, jobs: ['battery'] },
    { id: 's6', kind: 'service', date: '2025-07-22', miles: 142_600, text: 'Oil filter housing gasket replaced', cost: 560, jobs: ['oil-filter-housing-gasket'] },
    { id: 's7', kind: 'fault', date: '2026-12-20', miles: 151_900, text: 'Coolant outlet neck sheared off at the cylinder head', jobs: ['coolant-flange'] },
  ],
}

/** Invented. The total is $100 more than its lines, on purpose. */
export const sampleQuote = `Water pump replacement
  Parts $890.00
  Labor 5.5 hrs @ $185/hr $1,017.50
Thermostat replacement $640.00
Coolant flush $289.00
Fuel injector cleaning $189.00
Shop supplies $68.00
Tax $142.00
Total $3,335.50`
