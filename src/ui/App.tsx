import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { todayIso } from '../lib/dates'
import { loadGarage, saveGarage } from '../lib/store'
import type { Garage } from '../lib/types'
import { CodesPage } from './Codes'
import { ForecastPage } from './Forecast'
import { HistoryPage } from './History'
import { MethodPage } from './Method'
import { QuotePage } from './Quote'
import { href, PAGES, useRoute, type Page } from './route'

const LABELS: Record<Page, string> = {
  forecast: 'Forecast',
  history: 'History',
  codes: 'Codes',
  quote: 'Quote',
  method: 'Method',
}

export type Update = (next: Garage, notice?: string) => void

export interface PageProps {
  garage: Garage
  today: string
  update: Update
  params: URLSearchParams
  setParam: (key: string, value: string | undefined) => void
}

function renderPage(page: Page, props: PageProps) {
  switch (page) {
    case 'forecast':
      return <ForecastPage {...props} />
    case 'history':
      return <HistoryPage {...props} />
    case 'codes':
      return <CodesPage {...props} />
    case 'quote':
      return <QuotePage {...props} />
    case 'method':
      return <MethodPage {...props} />
    default: {
      const never: never = page
      return never
    }
  }
}

export function App() {
  const [garage, setGarage] = useState(loadGarage)
  const [notice, setNotice] = useState<{ text: string; undo: Garage }>()
  const [unsaved, setUnsaved] = useState(false)
  const [route, setParam] = useRoute()
  const today = useMemo(() => todayIso(), [])
  const current = useRef(garage)

  const update = useCallback<Update>((next, text) => {
    const previous = current.current
    current.current = next
    setGarage(next)
    setUnsaved(!saveGarage(next))
    setNotice(text ? { text, undo: previous } : undefined)
  }, [])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(undefined), 10_000)
    return () => clearTimeout(t)
  }, [notice])

  useEffect(() => {
    document.title = `${LABELS[route.page]} | Dipstick`
    scrollTo(0, 0)
  }, [route.page])

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>
        Skip to content
      </a>
      <header className="top">
        <div className="container top-row">
          <a className="mark" href={href('forecast')} aria-label="Dipstick, home">
            Dipstick
          </a>
          <nav aria-label="Main">
            {PAGES.map((p) => (
              <a key={p} href={href(p)} aria-current={p === route.page ? 'page' : undefined}>
                {LABELS[p]}
              </a>
            ))}
          </nav>
        </div>
      </header>
      {garage.sample && (
        <div className="sample">
          <div className="container sample-row">
            <span>This is a sample car with an invented history.</span>
            <a href={href('history')}>Use my car</a>
          </div>
        </div>
      )}
      {unsaved && (
        <p className="container error" role="alert">
          This browser is blocking storage. Save a file from the History page before you close the tab.
        </p>
      )}
      <main id="main" tabIndex={-1} className="container">
        {renderPage(route.page, { garage, today, update, params: route.params, setParam })}
      </main>
      <div className="toast-area" role="status">
        {notice && (
          <div className="toast">
            {notice.text}
            <button type="button" onClick={() => update(notice.undo)}>
              Undo
            </button>
          </div>
        )}
      </div>
    </>
  )
}
