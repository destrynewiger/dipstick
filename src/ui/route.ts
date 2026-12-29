import { useCallback, useEffect, useState } from 'react'

export const PAGES = ['forecast', 'history', 'codes', 'quote', 'method'] as const
export type Page = (typeof PAGES)[number]

export interface Route {
  page: Page
  params: URLSearchParams
}

function read(): Route {
  const [path = '', query = ''] = location.hash.replace(/^#\/?/, '').split('?')
  return { page: PAGES.find((p) => p === path) ?? 'forecast', params: new URLSearchParams(query) }
}

export const href = (page: Page, params: Record<string, string> = {}) => {
  const q = new URLSearchParams(params).toString()
  return `#/${page}${q ? `?${q}` : ''}`
}

export function useRoute(): [Route, (key: string, value: string | undefined) => void] {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const sync = () => setRoute(read())
    addEventListener('hashchange', sync)
    return () => removeEventListener('hashchange', sync)
  }, [])
  const setParam = useCallback((key: string, value: string | undefined) => {
    const { page, params } = read()
    if (value) params.set(key, value)
    else params.delete(key)
    history.replaceState(null, '', href(page, Object.fromEntries(params)))
    setRoute(read())
  }, [])
  return [route, setParam]
}
