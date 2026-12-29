import { useId, useState } from 'react'
import { sources } from '../lib/data'
import { readFile } from '../lib/ocr'

const finite = (n: number) => (Number.isFinite(n) ? n : 0)
export const usd = (n: number) => `$${Math.round(finite(n)).toLocaleString('en-US')}`
export const range = (low: number, high: number) => `${usd(low)} to ${usd(high)}`
export const miles = (n: number) => `${Math.round(finite(n)).toLocaleString('en-US')} mi`

export function SourceLinks({ ids }: { ids: string[] }) {
  return (
    <span className="sources">
      {ids.length === 1 ? 'Source: ' : 'Sources: '}
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && ', '}
          <a href={sources[id]?.url} target="_blank" rel="noreferrer">
            {sources[id]?.title.split(':')[0]}
          </a>
        </span>
      ))}
    </span>
  )
}

interface FileReadProps {
  label: string
  accept: string
  onText: (text: string) => void
}

export function FileRead({ label, accept, onText }: FileReadProps) {
  const id = useId()
  const [state, setState] = useState<{ busy?: string; error?: string }>({})
  const pick = async (file: File | undefined) => {
    if (!file) return
    setState({ busy: file.name })
    try {
      const text = await readFile(file)
      if (text.trim()) {
        setState({})
        onText(text)
      } else setState({ error: `No text found in ${file.name}. Try a sharper photo, or type it in.` })
    } catch {
      setState({ error: `Could not read ${file.name}. Try a photo, PDF, CSV or text file.` })
    }
  }
  return (
    <div className="file">
      <input
        id={id}
        className="visually-hidden"
        type="file"
        accept={accept}
        disabled={!!state.busy}
        onChange={(e) => {
          void pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <label htmlFor={id} className="btn">
        {state.busy ? 'Reading…' : label}
      </label>
      <span role="status" className={state.error ? 'hint error' : 'hint'}>
        {state.error ?? (state.busy ? `Reading ${state.busy} on this device` : '')}
      </span>
    </div>
  )
}
