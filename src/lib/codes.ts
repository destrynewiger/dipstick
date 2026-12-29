import { codes } from './data'
import type { FaultCode } from './types'

/** Finds codes in typed text or text read from a photo, allowing for O/0 and I/1 mix-ups. */
export function findCodes(text: string): string[] {
  const found = new Set<string>()
  for (const token of text.toUpperCase().split(/[^A-Z0-9]+/)) {
    if (codes.has(token)) {
      found.add(token)
      continue
    }
    if (!/^[PBCU][0-9OQDILSA-F]{4}$/.test(token)) continue
    const digits = token.slice(1).replace(/[OQ]/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5')
    const fixed = token[0]! + digits
    // One real digit is enough for a scanner misread such as PO3OO. A word with no digit is not a code.
    if (/^[PBCU][0-3][0-9A-F]{3}$/.test(fixed) && (token.match(/\d/g)?.length ?? 0) >= 1) found.add(fixed)
  }
  return [...found]
}

const AREAS: Record<string, string> = {
  P: 'engine or transmission',
  B: 'body electronics',
  C: 'brakes, steering or suspension',
  U: 'communication between modules',
}
const P_GROUPS: Record<string, string> = {
  '0': 'fuel and air metering',
  '1': 'fuel and air metering',
  '2': 'fuel injectors',
  '3': 'ignition or misfire',
  '4': 'emissions control',
  '5': 'speed, idle or electrical supply',
  '6': 'control module',
  '7': 'transmission',
  '8': 'transmission',
}

export type CodeInfo = { known: true; entry: FaultCode } | { known: false; code: string; area: string; makerSpecific: boolean }

export function explainCode(code: string): CodeInfo {
  const entry = codes.get(code)
  if (entry) return { known: true, entry }
  const makerSpecific = code[1] === '1' || (code[0] === 'P' && code[1] === '3' && code[2]! < '4') || (code[0] !== 'P' && code[1] === '2')
  const group = code[0] === 'P' && code[1] === '0' ? P_GROUPS[code[2]!] : undefined
  return { known: false, code, makerSpecific, area: group ?? AREAS[code[0]!] ?? 'an unknown system' }
}
