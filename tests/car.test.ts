import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { describe, expect, it } from 'vitest'
import { readGarage } from '../src/lib/store'
import { explainGarage } from '../scripts/garage.mjs'

const run = promisify(execFile)
const repo = path.resolve(import.meta.dirname, '..')

async function cli(script: string, cwd: string) {
  try {
    const { stdout, stderr } = await run(process.execPath, [path.join(repo, 'scripts', script)], { cwd, env: { ...process.env, DIPSTICK_ROOT: cwd } })
    return { code: 0, stdout, stderr }
  } catch (err) {
    const e = err as { code: number; stdout: string; stderr: string }
    return { code: e.code, stdout: e.stdout, stderr: e.stderr }
  }
}

function pdfWith(pages: string[]) {
  const objects: string[] = []
  const kids = pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ')
  objects.push('<< /Type /Catalog /Pages 2 0 R >>')
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`)
  pages.forEach((text, i) => {
    const pageNo = 3 + i * 2
    const contentNo = pageNo + 1
    const stream = `BT /F1 18 Tf 40 80 Td (${text}) Tj ET`
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Contents ${contentNo} 0 R /Resources << /Font << /F1 ${3 + pages.length * 2} 0 R >> >> >>`)
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  })
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  let body = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((obj, i) => {
    offsets.push(body.length)
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`
  })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const off of offsets.slice(1)) body += `${String(off).padStart(10, '0')} 00000 n \n`
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return body
}

describe('local car folder', () => {
  it('is ignored by git', async () => {
    const dir = path.join(repo, 'my-car')
    const existed = existsSync(dir)
    await mkdir(dir, { recursive: true })
    const probe = path.join(dir, 'ignore-probe.json')
    await writeFile(probe, '{}\n')
    const ignored = await run('git', ['check-ignore', '-v', 'my-car/ignore-probe.json'], { cwd: repo })
    expect(ignored.stdout).toMatch(/my-car/)
    const status = await run('git', ['status', '--porcelain', '--', 'my-car'], { cwd: repo })
    expect(status.stdout.trim()).toBe('')
    await rm(probe)
    if (!existed) await rm(dir, { recursive: true })
  })

  it('creates a car once and refuses to overwrite it', async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), 'dipstick-'))
    const first = await cli('new-car.mjs', cwd)
    expect(first.code).toBe(0)
    const garage = await readFile(path.join(cwd, 'my-car', 'garage.json'), 'utf8')
    expect(readGarage(garage)?.sample).toBe(false)
    await writeFile(path.join(cwd, 'my-car', 'notes.md'), 'keep me\n')
    const second = await cli('new-car.mjs', cwd)
    expect(second.code).not.toBe(0)
    expect(second.stderr).toMatch(/already exists/)
    expect(await readFile(path.join(cwd, 'my-car', 'notes.md'), 'utf8')).toBe('keep me\n')
  })

  it('explains a bad car file and accepts a filled one', async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), 'dipstick-'))
    await cli('new-car.mjs', cwd)
    const blank = await cli('check-car.mjs', cwd)
    expect(blank.code).not.toBe(0)
    expect(blank.stderr).toMatch(/year/)
    expect(blank.stderr).toMatch(/make/)
    const filled = {
      version: 1,
      sample: false,
      vehicle: { year: 2014, make: 'Honda', model: 'Civic', engine: '', vin: '', miles: 86000, milesDate: '2026-12-29', original: [] },
      records: [],
    }
    expect(explainGarage(JSON.stringify(filled))).toEqual([])
    expect(readGarage(JSON.stringify(filled))).toBeDefined()
    await writeFile(path.join(cwd, 'my-car', 'garage.json'), JSON.stringify(filled))
    const ok = await cli('check-car.mjs', cwd)
    expect(ok.code).toBe(0)
    expect(ok.stdout).toMatch(/complete/)
  })

  it('extracts manual pages with page numbers', async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), 'dipstick-'))
    await cli('new-car.mjs', cwd)
    await writeFile(path.join(cwd, 'my-car', 'manual', 'owners.pdf'), pdfWith(['Oil capacity is listed here', 'Tire pressure is listed here']))
    const result = await cli('manual.mjs', cwd)
    expect(result.code).toBe(0)
    const page1 = await readFile(path.join(cwd, 'my-car', 'manual', 'text', 'owners', 'page-0001.txt'), 'utf8')
    const page2 = await readFile(path.join(cwd, 'my-car', 'manual', 'text', 'owners', 'page-0002.txt'), 'utf8')
    expect(page1).toMatch(/^Page 1/)
    expect(page1).toMatch(/Oil capacity/)
    expect(page2).toMatch(/^Page 2/)
    expect(page2).toMatch(/Tire pressure/)
    expect(`${result.stdout}\n${result.stderr}`).not.toMatch(/standardFontDataUrl|Warning:/)
  })

  it('warns when a scanned PDF has no readable text', async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), 'dipstick-'))
    await cli('new-car.mjs', cwd)
    await writeFile(path.join(cwd, 'my-car', 'manual', 'scan.pdf'), pdfWith(['', '']))
    const result = await cli('manual.mjs', cwd)
    expect(result.code).toBe(0)
    expect(result.stderr).toMatch(/scan with no readable text/)
    const note = await readFile(path.join(cwd, 'my-car', 'manual', 'text', 'scan', 'scan-warning.txt'), 'utf8')
    expect(note).toMatch(/could not be read/)
    const skill = await readFile(path.join(repo, '.claude', 'skills', 'ask-the-manual', 'SKILL.md'), 'utf8')
    expect(skill).toMatch(/could not be read/)
    expect(skill).toMatch(/Do not say the manual does not cover the question/)
  })
})
