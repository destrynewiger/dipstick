import { useMemo, useState } from 'react'
import { jobsFor } from '../lib/data'
import { AREAS, checkQuote, parseQuote, type Area, type CheckedItem, type Verdict } from '../lib/quote'
import { sampleQuote } from '../lib/sample'
import type { PageProps } from './App'
import { FileRead, range, SourceLinks, usd } from './bits'

const VERDICTS: Record<Verdict, string> = {
  'far-above': 'Far above usual',
  above: 'Above usual',
  fair: 'Usual price',
  below: 'Below usual',
  'no-price': 'No price given',
  unknown: 'Ask about this',
}
const AREA_LABELS: Record<Area, string> = { low: 'Lower-cost area', typical: 'Typical US area', high: 'Expensive metro' }

function headline(items: CheckedItem[], over: number, asks: number): string {
  if (over > 0) return `${usd(over)} above the usual range`
  if (asks > 0) return `${asks === 1 ? 'One thing' : `${asks} things`} to ask about`
  return items.every((i) => i.verdict === 'no-price') ? 'Here is what that work usually costs' : 'This quote looks fair'
}

export function QuotePage({ garage, today }: PageProps) {
  const [text, setText] = useState(garage.sample ? sampleQuote : '')
  const [area, setArea] = useState<Area>('typical')
  const [dealer, setDealer] = useState(false)
  const [copied, setCopied] = useState<'yes' | 'failed'>()
  const report = useMemo(
    () => checkQuote(parseQuote(text, jobsFor(garage.vehicle)), garage, today, area, dealer),
    [text, garage, today, area, dealer],
  )
  const asks = [...report.items.flatMap((i) => i.flags), ...report.flags].filter((f) => f.level === 'ask').length
  const change = (t: string) => {
    setText(t)
    setCopied(undefined)
  }
  const copy = () =>
    navigator.clipboard.writeText(report.questions.map((q) => `- ${q}`).join('\n')).then(
      () => setCopied('yes'),
      () => setCopied('failed'),
    )

  return (
    <>
      <div className="intro">
        <h1>Is this quote fair?</h1>
        <p className="lead">Paste what the mechanic wrote or said. Prices are optional.</p>
      </div>
      <div className="quote">
        <form className="quote-in" onSubmit={(e) => e.preventDefault()}>
          <label>
            {garage.sample ? 'Quote (this one is invented)' : 'Quote'}
            <textarea name="quote" rows={13} spellCheck={false} placeholder={'Water pump replacement $1,250\nCoolant flush $230\nTotal $1,480'} value={text} onChange={(e) => change(e.target.value)} />
          </label>
          <FileRead label="Read a photo or PDF" accept="image/*,application/pdf,text/plain" onText={change} />
          <div className="pair">
            <label>
              Area
              <select name="area" value={area} onChange={(e) => setArea(e.target.value as Area)}>
                {(Object.keys(AREAS) as Area[]).map((a) => (
                  <option key={a} value={a}>
                    {AREA_LABELS[a]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Shop
              <select name="shop" value={dealer ? 'dealer' : 'independent'} onChange={(e) => setDealer(e.target.value === 'dealer')}>
                <option value="independent">Independent</option>
                <option value="dealer">Dealer</option>
              </select>
            </label>
          </div>
        </form>

        <section className="quote-out" aria-label="Result">
          {!report.items.length ? (
            <div className="empty">
              <h2>{text.trim() ? 'No repairs found in that text' : 'The check appears here'}</h2>
              <p>{text.trim() ? 'Name the job on each line, such as “Alternator $450”.' : 'Each line gets a usual price, and you get questions to ask the shop.'}</p>
            </div>
          ) : (
            <>
              <h2 className="verdict">{headline(report.items, report.over, asks)}</h2>
              <ul className="items">
                {report.items.map((item, i) => (
                  <li key={i}>
                    <div className="item-head">
                      <h3>{item.label}</h3>
                      <span className={`tag tag-${item.verdict}`}>{VERDICTS[item.verdict]}</span>
                    </div>
                    <p className="num">
                      {item.amount !== undefined && <>Quoted {usd(item.amount)}. </>}
                      {item.combined !== undefined && <>Together with the jobs above, {usd(item.combined)}. </>}
                      {item.range && <>Usual {range(...item.range)}.</>}
                    </p>
                    {item.flags.map((f) => (
                      <p key={f.text} className="flag">
                        {f.text} {f.sources && <SourceLinks ids={f.sources} />}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
              {report.flags.length > 0 && (
                <>
                  <h3>Across the whole quote</h3>
                  <ul className="plain">
                    {report.flags.map((f) => (
                      <li key={f.text}>{f.text}</li>
                    ))}
                  </ul>
                </>
              )}
              <div className="ask">
                <h3>Ask the shop</h3>
                <ol>
                  {report.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ol>
                <button type="button" className="btn btn-primary" onClick={() => void copy()}>
                  {copied === 'yes' ? 'Copied' : 'Copy questions'}
                </button>
                {copied === 'failed' && <span className="hint error">Copying is blocked. Select the text instead.</span>}
              </div>
              <p className="foot">A flag is a reason to ask, not proof of a bad shop. Rust, access and better parts can all raise a fair price.</p>
            </>
          )}
        </section>
      </div>
    </>
  )
}
