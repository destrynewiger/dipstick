import { useEffect, useRef, useState } from 'react'
import { codes, jobsFor } from '../lib/data'
import { findCodes } from '../lib/codes'
import { niceDate } from '../lib/dates'
import { holdLocalCar } from '../lib/localCar'
import { importText, newId, recordKey, type ImportResult } from '../lib/importRecords'
import { matchJobs } from '../lib/match'
import { decodeVin, findRecalls, type Recall } from '../lib/nhtsa'
import { sampleGarage } from '../lib/sample'
import { needsSetup, readGarage } from '../lib/store'
import type { CarRecord, Garage, RecordKind, Vehicle } from '../lib/types'
import type { PageProps } from './App'
import { FileRead, miles, usd } from './bits'

const KINDS: Record<RecordKind, string> = { service: 'Work done', fault: 'Problem', accident: 'Accident', odometer: 'Odometer' }

function fieldsFrom(garage: Garage) {
  const v = garage.vehicle
  const blank = garage.sample
  return {
    vin: blank ? '' : v.vin,
    year: blank || v.year < 1950 ? '' : String(v.year),
    make: blank ? '' : v.make,
    model: blank ? '' : v.model,
    engine: blank ? '' : v.engine,
    miles: blank ? '' : String(v.miles),
    perYear: blank || !v.milesPerYear ? '' : String(v.milesPerYear),
  }
}

export function CarForm({ garage, today, update }: PageProps) {
  const v = garage.vehicle
  const blank = garage.sample
  const [f, setF] = useState(() => fieldsFrom(garage))
  const [vinState, setVinState] = useState('')
  const dirty = useRef(false)
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => {
    dirty.current = true
    holdLocalCar(true)
    setF((prev) => ({ ...prev, [key]: e.target.value }))
  }
  useEffect(() => {
    if (dirty.current || garage.sample) return
    setF(fieldsFrom(garage))
  }, [garage])
  useEffect(() => () => holdLocalCar(false), [])
  const vinOk = /^[A-HJ-NPR-Z0-9]{17}$/i.test(f.vin.trim())

  const lookup = async () => {
    setVinState('Asking NHTSA…')
    try {
      const d = await decodeVin(f.vin.trim().toUpperCase())
      dirty.current = true
      holdLocalCar(true)
      setF((prev) => ({ ...prev, year: String(d.year), make: d.make, model: d.model, engine: d.engine }))
      setVinState(`Found ${d.year} ${d.make} ${d.model}.`)
    } catch (e) {
      setVinState(`${e instanceof Error ? e.message : 'The lookup failed'}. Fill in the car by hand.`)
    }
  }

  const save = () => {
    const changedMiles = blank || Number(f.miles) !== v.miles
    const vehicle: Vehicle = {
      vin: f.vin.trim().toUpperCase(),
      year: Number(f.year),
      make: f.make.trim(),
      model: f.model.trim(),
      engine: f.engine.trim(),
      miles: Number(f.miles),
      milesDate: changedMiles ? today : v.milesDate,
      milesPerYear: Number(f.perYear) || undefined,
      original: blank ? [] : v.original,
    }
    const placeholder = needsSetup(garage) || (v.miles === 0 && v.milesDate === '1970-01-01')
    const old: CarRecord[] = !blank && !placeholder && changedMiles && v.milesDate !== today ? [{ id: newId(), kind: 'odometer', date: v.milesDate, miles: v.miles, text: 'Odometer reading', jobs: [] }] : []
    dirty.current = false
    update({ version: 1, sample: false, vehicle, records: blank ? [] : [...garage.records, ...old] }, 'Car saved on this computer.')
  }

  return (
    <form
      className="car-form"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="vin">
        <label>
          VIN, optional
          <input type="text" name="vin" autoComplete="off" spellCheck={false} maxLength={17} value={f.vin} onChange={set('vin')} />
        </label>
        <button type="button" className="btn" disabled={!vinOk} onClick={() => void lookup()}>
          Look up at NHTSA
        </button>
        <span className="hint" role="status">
          {vinState}
        </span>
      </div>
      <div className="fields">
        <label>
          Year
          <input type="number" name="year" inputMode="numeric" required min={1950} max={Number(today.slice(0, 4)) + 1} value={f.year} onChange={set('year')} />
        </label>
        <label>
          Make
          <input type="text" name="make" required value={f.make} onChange={set('make')} />
        </label>
        <label>
          Model
          <input type="text" name="model" required value={f.model} onChange={set('model')} />
        </label>
        <label>
          Engine
          <input type="text" name="engine" placeholder="If known" value={f.engine} onChange={set('engine')} />
        </label>
        <label>
          Miles today
          <input type="number" name="miles" inputMode="numeric" required min={0} max={999999} value={f.miles} onChange={set('miles')} />
        </label>
        <label>
          Miles per year
          <input type="number" name="perYear" inputMode="numeric" min={0} max={200000} placeholder="Worked out" value={f.perYear} onChange={set('perYear')} />
        </label>
      </div>
      <button type="submit" className="btn btn-primary">
        {blank ? 'Start with this car' : 'Save car'}
      </button>
    </form>
  )
}

function Recalls({ vehicle }: { vehicle: Vehicle }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string; list?: Recall[] }>({})
  const run = async () => {
    setState({ busy: true })
    try {
      setState({ list: await findRecalls(vehicle.year, vehicle.make, vehicle.model) })
    } catch {
      setState({ error: 'NHTSA did not answer. Try again later.' })
    }
  }
  return (
    <section>
      <h2>Recalls</h2>
      <p className="hint">Recall repairs are free at a dealer. This list covers the model. Your own car may be done already.</p>
      <button type="button" className="btn" disabled={state.busy} onClick={() => void run()}>
        {state.busy ? 'Asking NHTSA…' : 'Look up recalls'}
      </button>
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      {state.list && !state.list.length && <p>NHTSA lists none for this model name. Check the VIN at nhtsa.gov/recalls to be sure.</p>}
      {state.list?.map((r) => (
        <details key={r.campaign}>
          <summary>
            {r.campaign}: {r.component.toLowerCase()}
          </summary>
          <p>{r.summary}</p>
        </details>
      ))}
    </section>
  )
}

function Import({ garage, update }: PageProps) {
  const [text, setText] = useState('')
  const [result, setResult] = useState<ImportResult>()
  const [skip, setSkip] = useState<ReadonlySet<string>>(new Set())
  const jobs = jobsFor(garage.vehicle)
  const known = new Set(garage.records.map(recordKey))

  const run = (raw: string) => {
    const r = importText(raw, jobs)
    setText(raw)
    setResult(r)
    setSkip(new Set(r.records.filter((x) => known.has(recordKey(x))).map((x) => x.id)))
  }
  const kept = result?.records.filter((r) => !skip.has(r.id)) ?? []

  return (
    <section>
      <h2>Add records</h2>
      <p className="hint">Carfax reports, invoices, spreadsheets or your own notes. Dates are read as month first.</p>
      <label>
        Paste text
        <textarea name="records" rows={6} placeholder={'05/12/2019 62,331 mi Water pump replaced $840'} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="actions">
        <button type="button" className="btn btn-primary" disabled={!text.trim()} onClick={() => run(text)}>
          Find records
        </button>
        <FileRead label="Read a PDF, photo or CSV" accept="image/*,application/pdf,.csv,.tsv,.txt,text/plain,text/csv" onText={run} />
      </div>
      {result && (
        <div className="review" role="group" aria-label="Records found">
          <h3>{result.records.length ? `${result.records.length} found. Check them before saving.` : 'No dated records found'}</h3>
          {!result.records.length && <p>Each record needs a date, such as 05/12/2019.</p>}
          {result.skipped > 0 && <p className="hint">{result.skipped} lines had no date and were left out.</p>}
          <ul className="records">
            {result.records.map((r) => (
              <li key={r.id}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={!skip.has(r.id)}
                    onChange={() =>
                      setSkip((s) => {
                        const next = new Set(s)
                        if (!next.delete(r.id)) next.add(r.id)
                        return next
                      })
                    }
                  />
                  <RecordText r={r} names={(id) => jobs.get(id)?.name ?? id} />
                </label>
              </li>
            ))}
          </ul>
          {kept.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                update({ ...garage, records: [...garage.records, ...kept] }, `${kept.length} ${kept.length === 1 ? 'record' : 'records'} added.`)
                setResult(undefined)
                setText('')
              }}
            >
              Add {kept.length} {kept.length === 1 ? 'record' : 'records'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function RecordText({ r, names }: { r: CarRecord; names: (id: string) => string }) {
  return (
    <span className="record">
      <span className="record-when num">
        {niceDate(r.date)}
        {r.miles !== undefined && <span>{miles(r.miles)}</span>}
      </span>
      <span>
        <span className="part-name">{r.text}</span>
        <span className="part-meta">
          {KINDS[r.kind]}
          {r.kind === 'service' && (r.jobs.length ? `. Restarts the clock on: ${r.jobs.map(names).join(', ').toLowerCase()}` : '. No replaced part recognized')}
          {r.cost !== undefined && `. ${usd(r.cost)}`}
        </span>
      </span>
    </span>
  )
}

function AddOne({ garage, today, update }: PageProps) {
  const [kind, setKind] = useState<RecordKind>('fault')
  const [date, setDate] = useState(today)
  const [text, setText] = useState('')
  const [odo, setOdo] = useState('')
  const [zone, setZone] = useState<NonNullable<CarRecord['zone']>>('front')
  const jobs = jobsFor(garage.vehicle)
  const code = kind === 'fault' ? findCodes(text)[0] : undefined
  const found = kind === 'service' || (kind === 'fault' && !code) ? matchJobs(text, jobs) : []
  const names = found.map((id) => jobs.get(id)?.name.toLowerCase()).join(', ')
  let help = ''
  if (text.trim() && (kind === 'fault' || kind === 'service')) {
    if (code) help = codes.get(code)?.title ?? `Code ${code}`
    else help = names ? `Part: ${names}` : 'No known part named. It will be kept as a note.'
  }
  return (
    <section>
      <h2>Report something yourself</h2>
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault()
          const record: CarRecord = {
            id: newId(),
            kind,
            date,
            miles: Number(odo) || undefined,
            text: text.trim() || KINDS[kind],
            jobs: found,
            code,
            zone: kind === 'accident' ? zone : undefined,
          }
          update({ ...garage, records: [...garage.records, record] }, 'Record added.')
          setText('')
          setOdo('')
        }}
      >
        <label>
          Type
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as RecordKind)}>
            {(Object.keys(KINDS) as RecordKind[]).map((k) => (
              <option key={k} value={k}>
                {KINDS[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input type="date" name="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Miles
          <input type="number" name="miles" inputMode="numeric" min={0} max={999999} required={kind === 'odometer'} placeholder={kind === 'odometer' ? '' : 'Optional'} value={odo} onChange={(e) => setOdo(e.target.value)} />
        </label>
        {kind === 'accident' && (
          <label>
            Damage
            <select name="zone" value={zone} onChange={(e) => setZone(e.target.value as typeof zone)}>
              <option value="front">Front</option>
              <option value="rear">Rear</option>
              <option value="side">Side</option>
            </select>
          </label>
        )}
        {kind !== 'odometer' && (
          <label className="wide">
            What happened
            <input type="text" name="text" required placeholder={kind === 'fault' ? 'Coolant hose leaking, or P0420' : ''} value={text} onChange={(e) => setText(e.target.value)} />
            <span className="hint">{help}</span>
          </label>
        )}
        <button type="submit" className="btn">
          Add record
        </button>
      </form>
    </section>
  )
}

function Backup({ garage, update }: PageProps) {
  const [error, setError] = useState('')
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(garage, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `dipstick-${garage.vehicle.year}-${garage.vehicle.make}-${garage.vehicle.model}.json`.toLowerCase().replace(/\s+/g, '-')
    a.click()
    URL.revokeObjectURL(url)
  }
  const load = (text: string) => {
    const g: Garage | undefined = readGarage(text)
    setError(g ? '' : 'That is not a Dipstick file.')
    if (g) update({ ...g, sample: false }, 'File loaded.')
  }
  return (
    <section>
      <h2>Your file</h2>
      <p className="hint">Records stay on this computer. Save a file to keep a copy or move to another device.</p>
      <div className="actions">
        {!garage.sample && (
          <button type="button" className="btn" onClick={save}>
            Save a file
          </button>
        )}
        <FileRead label="Open a file" accept="application/json,.json" onText={load} />
        {!garage.sample && (
          <button type="button" className="btn" onClick={() => update(sampleGarage, 'Your car was erased from this computer.')}>
            Erase my car
          </button>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

export function HistoryPage(props: PageProps) {
  const { garage, update } = props
  const jobs = jobsFor(garage.vehicle)
  const records = [...garage.records].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      <div className="intro">
        <h1>{garage.sample || needsSetup(garage) ? 'Set up your car' : 'Car and history'}</h1>
        <p className="lead">{needsSetup(garage) ? 'Fill in the year, make and model. Claude can fill them in for you.' : 'More records make a sharper forecast. Everything stays on this computer.'}</p>
      </div>
      <CarForm key={garage.sample ? 'sample' : 'mine'} {...props} />
      <div className="stack">
        {!garage.sample && (
          <>
            <Import {...props} />
            <AddOne {...props} />
          </>
        )}
        <section>
          <h2>{garage.sample ? 'Sample records' : `Records (${records.length})`}</h2>
          {!records.length && <p>None yet. Paste a report or add one by hand.</p>}
          <ul className="records">
            {records.map((r) => (
              <li key={r.id}>
                <RecordText r={r} names={(id) => jobs.get(id)?.name ?? id} />
                {!garage.sample && (
                  <button type="button" className="quiet" aria-label={`Remove ${r.text}`} onClick={() => update({ ...garage, records: garage.records.filter((x) => x.id !== r.id) }, 'Record removed.')}>
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
        {!garage.sample && <Recalls key={`${garage.vehicle.year}${garage.vehicle.model}`} vehicle={garage.vehicle} />}
        <Backup {...props} />
      </div>
    </>
  )
}
