import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const root = process.env.DIPSTICK_ROOT || process.cwd()
const manualDir = path.join(root, 'my-car', 'manual')
const outDir = path.join(manualDir, 'text')
const fonts = pathToFileURL(path.join(repo, 'node_modules', 'pdfjs-dist', 'standard_fonts') + path.sep).href

let names
try {
  names = await readdir(manualDir)
} catch {
  console.error('There is no my-car/manual folder. Run npm run new-car first.')
  process.exit(1)
}

const pdfs = names.filter((n) => n.toLowerCase().endsWith('.pdf')).sort()
if (!pdfs.length) {
  console.error('No PDF found in my-car/manual. Put the owner\'s manual there. Do not commit it.')
  process.exit(1)
}

await rm(outDir, { recursive: true, force: true })
await mkdir(outDir, { recursive: true })

for (const name of pdfs) {
  const data = new Uint8Array(await readFile(path.join(manualDir, name)))
  const doc = await getDocument({ data, disableWorker: true, standardFontDataUrl: fonts }).promise
  const stem = name.replace(/\.pdf$/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'manual'
  const dir = path.join(outDir, stem)
  await mkdir(dir, { recursive: true })
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const content = await page.getTextContent()
    const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' ').trim()
    const file = path.join(dir, `page-${String(n).padStart(4, '0')}.txt`)
    await writeFile(file, `Page ${n}\n\n${text}\n`)
  }
  console.log(`Wrote ${doc.numPages} pages from ${name} to my-car/manual/text/${stem}.`)
}
