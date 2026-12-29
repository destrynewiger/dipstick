import { codes, jobsFor, packs, sources } from '../lib/data'
import { AREAS, DEALER } from '../lib/quote'
import type { PageProps } from './App'

export function MethodPage({ garage }: PageProps) {
  const forecastable = [...jobsFor(garage.vehicle).values()].filter((j) => j.life).length
  return (
    <div className="prose">
      <h1>How the numbers work</h1>
      <h2>The forecast</h2>
      <p>
        Each of the {forecastable} forecast parts has a usual life, in miles or years. Dipstick reads the two ends of that range as the points where 20% and 80% of parts have failed, and fits a Weibull
        curve through them. That reading is our assumption. The sources only give a range.
      </p>
      <p>A replacement in your records restarts the clock. With no record, a part may be original or may have been replaced at some unknown time, and the forecast weighs both.</p>
      <p>Where no lifespan is published, the range is 35% either side of the typical mileage at which shops do the job. This is weaker, because it only counts cars that needed the repair.</p>
      <p>The money figure is each chance times the middle of its price range, added up. It is an average over many similar cars. Accidents add a note and do not change the odds.</p>
      <h2>Quotes</h2>
      <p>
        Prices are US ranges before tax. The area setting moves the labor share by {AREAS.low} to {AREAS.high} times, and the dealer setting multiplies the total by {DEALER}. Both are our estimates. “Far
        above usual” means more than 25% over the top of the range.
      </p>
      <h2>Fault codes</h2>
      <p>
        There are {codes.size} codes with causes and first checks. They were written for this project from general repair knowledge, except where a source is linked. No mechanic has reviewed them yet.
      </p>
      <h2>Your data</h2>
      <p>
        Records, photos and quotes stay on this computer. The one exception is the VIN and recall lookups. They contact NHTSA, the US road safety agency, and only when you press the button.
      </p>
      <h2>Sources</h2>
      <p>Engine data packs: {packs.map((p) => p.name).join('; ')}.</p>
      <ul className="plain">
        {Object.entries(sources).map(([id, s]) => (
          <li key={id}>
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
