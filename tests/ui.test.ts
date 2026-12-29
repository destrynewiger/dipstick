/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import blankCar from '../car-template/garage.json'
import { holdLocalCar, localCarHeld } from '../src/lib/localCar'
import { readGarage } from '../src/lib/store'
import { App } from '../src/ui/App'
import { CarForm } from '../src/ui/History'

const garage = readGarage(JSON.stringify(blankCar))!

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
window.scrollTo = () => undefined

let root: Root | undefined
let host: HTMLDivElement | undefined

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = undefined
  host = undefined
  holdLocalCar(false)
  localStorage.clear()
  vi.unstubAllGlobals()
  location.hash = ''
})

function mount(node: ReturnType<typeof createElement>) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(node))
  return host
}

function setInput(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('blank first run', () => {
  it('shows Set up your car and never prints NaN', async () => {
    const body = `${JSON.stringify(blankCar, null, 2)}\n`
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ text: body, hash: 'abc' }), { status: 200, headers: { 'content-type': 'application/json' } }))
    const view = mount(createElement(App))
    await flush()
    expect(view.textContent).toContain('Set up your car')
    expect(view.textContent).toContain('Claude can fill them in')
    expect(view.querySelector('main a[href="#/history"]')?.textContent).toMatch(/car form/i)
    expect(view.textContent).not.toMatch(/NaN/)
    expect(view.textContent).not.toMatch(/\b0\b.*set aside|set aside \$NaN/)
  })

  it('writes the saved car to the local file', async () => {
    const puts: string[] = []
    const body = `${JSON.stringify(blankCar, null, 2)}\n`
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/__dipstick/garage') && init?.method === 'PUT') {
        puts.push(String(init.body))
        return new Response(JSON.stringify({ text: String(init.body), hash: 'saved' }), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      return new Response(JSON.stringify({ text: body, hash: 'abc' }), { status: 200, headers: { 'content-type': 'application/json' } })
    })
    location.hash = '#/history'
    const view = mount(createElement(App))
    await flush()
    expect(view.textContent).toContain('Set up your car')
    const year = view.querySelector('input[name="year"]') as HTMLInputElement
    const make = view.querySelector('input[name="make"]') as HTMLInputElement
    const model = view.querySelector('input[name="model"]') as HTMLInputElement
    const miles = view.querySelector('input[name="miles"]') as HTMLInputElement
    expect(year.value).toBe('')
    act(() => {
      setInput(year, '2014')
      setInput(make, 'Honda')
      setInput(model, 'Civic')
      setInput(miles, '86000')
    })
    await act(async () => {
      view.querySelector('form.car-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })
    expect(puts).toHaveLength(1)
    const saved = JSON.parse(puts[0]!) as { vehicle: { year: number; make: string; model: string }; records: unknown[] }
    expect(saved.vehicle).toMatchObject({ year: 2014, make: 'Honda', model: 'Civic' })
    expect(saved.records).toEqual([])
  })
})

describe('car form hold', () => {
  it('releases the file hold when the form unmounts without saving', () => {
    const view = mount(
      createElement(CarForm, {
        garage,
        today: '2026-12-29',
        update: () => undefined,
        params: new URLSearchParams(),
        setParam: () => undefined,
      }),
    )
    const make = view.querySelector('input[name="make"]') as HTMLInputElement
    act(() => setInput(make, 'Honda'))
    expect(localCarHeld()).toBe(true)
    act(() => root!.unmount())
    root = undefined
    expect(localCarHeld()).toBe(false)
  })
})
