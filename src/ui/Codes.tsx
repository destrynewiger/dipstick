import { useState } from 'react'
import { explainCode, findCodes } from '../lib/codes'
import { jobsFor } from '../lib/data'
import { openFaults } from '../lib/forecast'
import { newId } from '../lib/importRecords'
import type { FaultCode } from '../lib/types'
import type { PageProps } from './App'
import { FileRead, range, SourceLinks } from './bits'

const URGENCY: Record<FaultCode['urgency'], string> = {
  stop: 'Stop driving until checked',
  soon: 'Get it checked soon',
  watch: 'Safe to watch for now',
}

export function CodesPage({ garage, today, update, params, setParam }: PageProps) {
  const query = params.get('q') ?? ''
  const [missed, setMissed] = useState<string>()
  const found = findCodes(query)
  const jobs = jobsFor(garage.vehicle)
  const saved = new Set(openFaults(garage).map((f) => f.code))

  const fromPhoto = (text: string) => {
    const hits = findCodes(text)
    setMissed(hits.length ? undefined : text.trim().slice(0, 160))
    if (hits.length) setParam('q', hits.join(' '))
  }

  return (
    <>
      <div className="intro">
        <h1>What does the code mean?</h1>
        <p className="lead">Take a photo of the scanner screen, or type the code.</p>
      </div>
      <div className="lookup">
        <label>
          Fault code
          <input
            type="text"
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="P0420"
            value={query}
            onChange={(e) => {
              setMissed(undefined)
              setParam('q', e.target.value)
            }}
          />
        </label>
        <FileRead label="Read a photo" accept="image/*" onText={fromPhoto} />
      </div>
      {missed !== undefined && (
        <p className="error" role="alert">
          No code found in that photo. It read as: “{missed}”. Try a closer shot, or type the code.
        </p>
      )}
      {query.trim().length > 3 && !found.length && !missed && <p className="hint">That does not look like a fault code. Most are a letter and four digits, such as P0420.</p>}

      {found.map((code) => {
        const info = explainCode(code)
        if (!info.known)
          return (
            <article key={code} className="result">
              <h2>{code}</h2>
              <p>
                Dipstick has no entry for this code. Its format points to {info.area}.{' '}
                {info.makerSpecific ? 'It is set by the car maker, so ask a shop with the maker’s scanner.' : 'It is a standard code, so any shop can look it up.'}
              </p>
            </article>
          )
        const { entry } = info
        return (
          <article key={code} className="result">
            <div className="result-head">
              <h2>
                {entry.code}: {entry.title}
              </h2>
              <span className={`tag ${entry.urgency === 'stop' ? 'tag-stop' : ''}`}>{URGENCY[entry.urgency]}</span>
            </div>
            <p>
              <strong>Do this first.</strong> {entry.first}
            </p>
            <table>
              <caption>Possible causes, in the order to check them</caption>
              <thead>
                <tr>
                  <th scope="col">Cause</th>
                  <th scope="col">Usual cost to fix</th>
                </tr>
              </thead>
              <tbody>
                {entry.causes.map((id) => {
                  const job = jobs.get(id)
                  return (
                    job && (
                      <tr key={id}>
                        <th scope="row">{job.name}</th>
                        <td className="num">{range(job.price.low, job.price.high)}</td>
                      </tr>
                    )
                  )
                })}
              </tbody>
            </table>
            {entry.sources && (
              <p>
                <SourceLinks ids={entry.sources} />
              </p>
            )}
            <button
              type="button"
              className="btn"
              disabled={saved.has(code)}
              onClick={() =>
                update(
                  { ...garage, records: [...garage.records, { id: newId(), kind: 'fault', date: today, text: `${entry.code}: ${entry.title}`, jobs: [], code }] },
                  `${code} saved to this car.`,
                )
              }
            >
              {saved.has(code) ? 'Saved to this car' : 'Save to this car'}
            </button>
          </article>
        )
      })}
      {found.length > 0 && <p className="foot">A code says what the car noticed, not which part is bad. Ask for the test result before you buy a part.</p>}
    </>
  )
}
