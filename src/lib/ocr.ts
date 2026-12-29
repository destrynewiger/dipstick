import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { createWorker, OEM, type Worker } from 'tesseract.js'

GlobalWorkerOptions.workerSrc = pdfWorker
const MAX_SCANNED_PAGES = 8

let reader: Promise<Worker> | undefined

function getReader(): Promise<Worker> {
  if (!reader) {
    const base = new URL('ocr/', document.baseURI).href
    reader = createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${base}worker.min.js`,
      corePath: base.replace(/\/$/, ''),
      langPath: base.replace(/\/$/, ''),
      workerBlobURL: false,
    })
    reader.catch(() => (reader = undefined))
  }
  return reader
}

async function readImage(image: Blob | HTMLCanvasElement): Promise<string> {
  const worker = await getReader()
  return (await worker.recognize(image)).data.text
}

async function readPdf(file: File): Promise<string> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const pdf = await task.promise
  try {
    let text = ''
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n)
      const { items } = await page.getTextContent()
      const pageText = items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : '')).join('')
      if (pageText.trim()) text += `${pageText}\n`
      else if (n <= MAX_SCANNED_PAGES) {
        const viewport = page.getViewport({ scale: 2 })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        await page.render({ canvas, viewport }).promise
        text += `${await readImage(canvas)}\n`
      }
    }
    return text
  } finally {
    await task.destroy()
  }
}

/** Reads a photo, PDF or text file. Everything runs on this device. */
export async function readFile(file: File): Promise<string> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return readPdf(file)
  if (file.type.startsWith('image/')) return readImage(file)
  return file.text()
}
