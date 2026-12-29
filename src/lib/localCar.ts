export interface LocalCar {
  text: string
  hash: string
}

let held = false

/** While the page has an edit that is not saved yet, a file change must not replace it. */
export function holdLocalCar(on: boolean) {
  held = on
}

export const localCarHeld = () => held

const localHost = () => location.hostname === 'localhost' || location.hostname === '127.0.0.1'

/** The file API exists only on the local dev server. A hosted build has no such route. */
export async function readLocalCar(): Promise<LocalCar | undefined> {
  if (!import.meta.env.DEV || !localHost()) return undefined
  try {
    const res = await fetch('/__dipstick/garage')
    if (!res.ok) return undefined
    const body = (await res.json()) as LocalCar
    return typeof body.text === 'string' && typeof body.hash === 'string' ? body : undefined
  } catch {
    return undefined
  }
}

export async function saveLocalCar(text: string, hash: string): Promise<{ ok: true; hash: string } | { ok: false; conflict?: LocalCar }> {
  const res = await fetch('/__dipstick/garage', { method: 'PUT', headers: { 'content-type': 'application/json', 'if-match': hash }, body: text })
  if (res.status === 409) {
    const body = (await res.json()) as LocalCar
    return { ok: false, conflict: body }
  }
  if (!res.ok) return { ok: false }
  const body = (await res.json()) as LocalCar
  return { ok: true, hash: body.hash }
}

export async function keepUnsaved(text: string): Promise<void> {
  await fetch('/__dipstick/unsaved', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: text })
}
