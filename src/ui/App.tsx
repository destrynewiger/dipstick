import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { todayIso } from '../lib/dates'
import { holdLocalCar, keepUnsaved, localCarHeld, readLocalCar, saveLocalCar } from '../lib/localCar'
import { loadGarage, needsSetup, readGarage, saveGarage } from '../lib/store'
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
  const [notice, setNotice] = useState<{ text: string; undo?: Garage }>()
  const [unsaved, setUnsaved] = useState(false)
  const [fromFile, setFromFile] = useState(false)
  const [route, setParam] = useRoute()
  const today = useMemo(() => todayIso(), [])
  const current = useRef(garage)
  const fileHash = useRef<string | undefined>(undefined)
  const saving = useRef(false)

  const show = (next: Garage) => {
    current.current = next
    setGarage(next)
  }

  const update = useCallback<Update>((next, text) => {
    const previous = current.current
    show(next)
    setNotice(text ? { text, undo: previous } : undefined)
    const hash = fileHash.current
    if (!hash) {
      setUnsaved(!saveGarage(next))
      return
    }
    saving.current = true
    const body = `${JSON.stringify(next, null, 2)}\n`
    void saveLocalCar(body, hash).then(async (result) => {
      if (result.ok) {
        fileHash.current = result.hash
        holdLocalCar(false)
        setUnsaved(false)
        return
      }
      if (result.conflict?.text) {
        await keepUnsaved(body)
        holdLocalCar(false)
        const disk = readGarage(result.conflict.text)
        fileHash.current = result.conflict.hash
        if (disk) show(disk)
        setNotice({ text: 'The car file changed while this page was open. Your edit is in my-car/garage.unsaved.json.' })
        return
      }
      setUnsaved(true)
    }).finally(() => {
      saving.current = false
    })
  }, [])

  useEffect(() => {
    let stop = false
    const pull = async () => {
      if (saving.current || localCarHeld()) return
      const file = await readLocalCar()
      if (stop || !file || file.hash === fileHash.current) return
      const next = readGarage(file.text)
      if (!next) return
      fileHash.current = file.hash
      setFromFile(true)
      if (JSON.stringify(next) !== JSON.stringify(current.current)) show(next)
    }
    void pull()
    const timer = setInterval(() => void pull(), 1500)
    return () => {
      stop = true
      clearInterval(timer)
    }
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
      {fromFile && !garage.sample && (
        <div className="sample">
          <div className="container sample-row">
            <span>This page is using the car file in my-car. Changes are saved there.</span>
          </div>
        </div>
      )}
      {unsaved && (
        <p className="container error" role="alert">
          This browser is blocking storage. Save a file from the History page before you close the tab.
        </p>
      )}
      <main id="main" tabIndex={-1} className="container">
        {needsSetup(garage) && route.page !== 'history' ? (
          <div className="intro">
            <h1>Set up your car</h1>
            <p className="lead">The car file has no year, make or model yet. Fill them in on the History page. Claude can fill them in for you.</p>
            <p>
              <a href={href('history')}>Open the car form</a>
            </p>
          </div>
        ) : (
          renderPage(route.page, { garage, today, update, params: route.params, setParam })
        )}
      </main>
      <div className="toast-area" role="status">
        {notice && (
          <div className="toast">
            {notice.text}
            {notice.undo && (
              <button type="button" onClick={() => update(notice.undo!)}>
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </>
  )
}
