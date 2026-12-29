import { useEffect, useState } from 'react'
import { packFor } from '../lib/data'
import { niceDate } from '../lib/dates'
import { expectedCost, forecast, HORIZON, monthLabel, type Outlook } from '../lib/forecast'
import { newId } from '../lib/importRecords'
import type { Garage, Severity } from '../lib/types'
import type { PageProps } from './App'
import { miles, range, SourceLinks, usd } from './bits'
import { Car } from './Car'
import { href } from './route'
import { chance, level, STEP_LABELS } from './scale'

const CELLS = 20
const RISK: Record<Severity, string> = {
  safety: 'Safety risk',
  engine: 'Can ruin the engine',
  strands: 'Can strand you',
  nuisance: 'Can wait a little',
}

function basisText(o: Outlook): string {
  if (o.replaced) return `Replaced at ${miles(o.replaced.miles)}`
  switch (o.basis) {
    case 'original':
      return 'Original part'
    case 'record':
    case 'unknown':
      return 'No record'
    default: {
      const never: never = o.basis
      return never
    }
  }
}

function lifeText(o: Outlook): string {
  const life = o.job.life
  if (!life) return o.job.knownFault?.text ?? 'No published lifespan, so it is not forecast.'
  const parts = [
    life.miles && `${life.miles[0].toLocaleString('en-US')} to ${life.miles[1].toLocaleString('en-US')} miles`,
    life.years && `${life.years[0]} to ${life.years[1]} years`,
  ].filter(Boolean)
  const lead = life.basis === 'published' ? 'Usual life' : 'Estimated life, built around the typical mileage at repair'
  return `${lead}: ${parts.join(' or ')}.`
}

function Detail({ o, garage, today, update }: { o: Outlook } & Pick<PageProps, 'garage' | 'today' | 'update'>) {
  const [date, setDate] = useState(today)
  const [odo, setOdo] = useState('')
  const { job } = o
  const life = [...(job.life?.sources ?? []), ...(job.knownFault?.sources ?? [])]
  const addRecord = (g: Garage) => ({
    ...g,
    records: [...g.records, { id: newId(), kind: 'service' as const, date, miles: Number(odo) || undefined, text: `${job.name} replaced`, jobs: [job.id] }],
  })
  const original = garage.vehicle.original.includes(job.id)
  const toggleOriginal = () => {
    const list = garage.vehicle.original.filter((id) => id !== job.id)
    update({ ...garage, vehicle: { ...garage.vehicle, original: original ? list : [...list, job.id] } })
  }
  return (
    <div className="detail">
      <dl>
        {o.reported && (
          <div>
            <dt>You reported</dt>
            <dd>
              {o.reported.text}, {niceDate(o.reported.date)}.
              {(job.severity === 'engine' || job.severity === 'safety') && <strong> Do not drive it until this is fixed.</strong>}
            </dd>
          </div>
        )}
        <div>
          <dt>If it fails</dt>
          <dd>{job.ifIgnored}</dd>
        </div>
        <div>
          <dt>How to check</dt>
          <dd>{job.check}</dd>
        </div>
        <div>
          <dt>Why this estimate</dt>
          <dd>
            {lifeText(o)} {o.basis === 'unknown' && job.life && 'With no record, it could be original or already replaced, so both are weighed.'}{' '}
            {o.basis !== 'unknown' && (o.curve[12] ?? 0) > 0.75 && 'It is past its usual life. If it was replaced since then, add that here. '}
            {life.length > 0 && <SourceLinks ids={life} />}
          </dd>
        </div>
        <div>
          <dt>Cost</dt>
          <dd>
            {range(job.price.low, job.price.high)}
            {job.price.unit ? ` ${job.price.unit}` : ''} before tax. {job.price.note} <SourceLinks ids={job.price.sources} />
          </dd>
        </div>
        {o.suspectedBy.length > 0 && (
          <div>
            <dt>Open code</dt>
            <dd>
              A possible cause of{' '}
              {o.suspectedBy.map((c) => (
                <a key={c} href={href('codes', { q: c })}>
                  {c}
                </a>
              ))}
              .
            </dd>
          </div>
        )}
        {o.accident && (
          <div>
            <dt>Accident</dt>
            <dd>This part sits near the damage from {niceDate(o.accident.date)}. Ask for a look. The estimate does not change.</dd>
          </div>
        )}
      </dl>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault()
          update(addRecord(garage), `${job.name} marked as replaced.`)
        }}
      >
        <label>
          Replaced on
          <input type="date" name="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Miles then
          <input type="number" name="miles" inputMode="numeric" min={0} max={999999} placeholder="Optional" value={odo} onChange={(e) => setOdo(e.target.value)} />
        </label>
        <button type="submit" className="btn">
          Save replacement
        </button>
        {!o.replaced && job.life && (
          <button type="button" className="btn" aria-pressed={original} onClick={toggleOriginal}>
            {original ? 'Marked as original' : 'Still original'}
          </button>
        )}
      </form>
    </div>
  )
}

export function ForecastPage({ garage, today, update, params, setParam }: PageProps) {
  const { odo, outlooks } = forecast(garage, today)
  const month = Math.min(HORIZON, Math.max(0, Number(params.get('in') ?? 12) || 0))
  const selected = params.get('part') ?? undefined
  const pack = packFor(garage.vehicle)
  const broken = outlooks.filter((o) => o.reported)
  const when = monthLabel(today, month)
  const v = garage.vehicle

  useEffect(() => {
    if (selected) document.getElementById(`row-${selected}`)?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const cells = Array.from({ length: CELLS }, (_, i) => Math.round(((i + 1) * HORIZON) / CELLS))

  return (
    <>
      <div className="intro">
        <h1>
          {v.year} {v.make} {v.model}
        </h1>
        <p className="lead">
          {month === 0 ? (
            <>Drag the slider to look ahead.</>
          ) : (
            <>
              By {when}, at about {miles(odo.miles + (month / 12) * odo.rate)}, set aside <strong>{usd(expectedCost(outlooks, month))}</strong> for parts that may wear out.
            </>
          )}
        </p>
        {broken.map((o) => (
          <p key={o.job.id} className="alert">
            <strong>Broken now:</strong> {o.job.name.toLowerCase()}, {range(o.job.price.low, o.job.price.high)} to fix.
            {(o.job.severity === 'engine' || o.job.severity === 'safety') && ' Do not drive it until this is fixed.'}
          </p>
        ))}
      </div>

      <div className="board">
        <section className="car-col" aria-label="Where the parts are">
          <Car outlooks={outlooks} month={month} selected={selected} onSelect={(id) => setParam('part', selected === id ? undefined : id)} />
          <ul className="legend" aria-label="Chance of failure">
            {STEP_LABELS.map((l, i) => (
              <li key={l}>
                <span className={`swatch l${i}`} />
                {l}
              </li>
            ))}
            <li>
              <span className="swatch broken" />
              Broken now
            </li>
          </ul>
        </section>

        <div className="timebar ledger-grid">
          <span className="time-now">
            <label htmlFor="when">Looking ahead to</label>
            <strong>{when}</strong>
          </span>
          <div className="time-track">
            <input
              id="when"
              type="range"
              min={0}
              max={HORIZON}
              step={1}
              value={month}
              aria-valuetext={when}
              onChange={(e) => setParam('in', e.target.value)}
            />
            <div className="ticks" aria-hidden="true">
              <span>Now</span>
              <span>{monthLabel(today, 30)}</span>
              <span>{monthLabel(today, 60)}</span>
            </div>
          </div>
          <span className="col-head">Chance</span>
          <span className="col-head">Cost</span>
        </div>

        <ol className="ledger">
          {outlooks.map((o, i) => {
            const open = selected === o.job.id
            const p = o.curve[month]
            return (
              <li key={o.job.id} id={`row-${o.job.id}`}>
                <button type="button" className="row ledger-grid" aria-expanded={open} onClick={() => setParam('part', open ? undefined : o.job.id)}>
                  <span className="part">
                    <span className={`num-chip ${o.reported ? 'broken' : `l${level(p)}`}`}>{i + 1}</span>
                    <span>
                      <span className="part-name">{o.job.name}</span>
                      <span className="part-meta">
                        {o.reported ? 'Reported broken' : `${basisText(o)}. ${o.job.severity ? RISK[o.job.severity] : ''}`}
                      </span>
                    </span>
                  </span>
                  {o.reported || p === undefined ? (
                    <span className="strip-note">{o.reported ? 'Needs fixing now' : 'Known weak point. Check by hand.'}</span>
                  ) : (
                    <span className="strip" aria-hidden="true">
                      {cells.map((m) => (
                        <span key={m} className={`l${level(o.curve[m])}`} />
                      ))}
                      <span className="cursor" style={{ transform: `translateX(${(month / HORIZON) * 100}%)` }} />
                    </span>
                  )}
                  <span className="figure">{o.reported ? 'Broken' : p === undefined ? 'Unknown' : chance(p)}</span>
                  <span className="figure">{range(o.job.price.low, o.job.price.high)}</span>
                </button>
                {open && <Detail o={o} garage={garage} today={today} update={update} />}
              </li>
            )
          })}
        </ol>
      </div>
      <p className="foot">
        {pack ? `Uses the ${pack.name} data pack.` : 'No data pack for this engine yet, so these are averages across all cars.'} Mileage grows by {miles(odo.rate)} a year
        {odo.rateFrom === 'average' ? ', a default until you add readings' : ''}. These are odds, not a diagnosis. <a href={href('method')}>How the numbers work</a>
      </p>
    </>
  )
}
