import { createHash } from 'node:crypto'
import { readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { explainGarage } from './scripts/garage.mjs'

const root = process.env.DIPSTICK_ROOT || process.cwd()
const garageFile = path.join(root, 'my-car', 'garage.json')
const unsavedFile = path.join(root, 'my-car', 'garage.unsaved.json')

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex')

function localOnly(req: { socket: { remoteAddress?: string }; headers: { host?: string } }) {
  const ip = req.socket.remoteAddress ?? ''
  const host = (req.headers.host ?? '').split(':')[0]
  const loopback = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1'
  return loopback && (host === 'localhost' || host === '127.0.0.1')
}

function readBody(req: import('node:http').IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > 1_000_000) {
        reject(new Error('too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

async function currentFile() {
  try {
    const text = await readFile(garageFile, 'utf8')
    return { text, hash: hashOf(text) }
  } catch {
    return undefined
  }
}

function localCar(): Plugin {
  return {
    name: 'dipstick-local-car',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0]
        if (url !== '/__dipstick/garage' && url !== '/__dipstick/unsaved') return next()
        if (!localOnly(req)) {
          res.statusCode = 403
          res.end('This car file is only available on this computer.')
          return
        }
        try {
          if (url === '/__dipstick/garage' && req.method === 'GET') {
            const file = await currentFile()
            if (!file) {
              res.statusCode = 404
              res.end('No local car file.')
              return
            }
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify(file))
            return
          }
          if (url === '/__dipstick/garage' && req.method === 'PUT') {
            const body = await readBody(req)
            const errors = explainGarage(body)
            if (errors.length) {
              res.statusCode = 400
              res.end(errors.join('\n'))
              return
            }
            const file = await currentFile()
            const expected = req.headers['if-match']
            if (!file || expected !== file.hash) {
              res.statusCode = 409
              res.setHeader('content-type', 'application/json')
              res.end(JSON.stringify(file ?? { text: '', hash: '' }))
              return
            }
            const tmp = `${garageFile}.tmp`
            await writeFile(tmp, body.endsWith('\n') ? body : `${body}\n`)
            await rename(tmp, garageFile)
            const saved = await currentFile()
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify(saved))
            return
          }
          if (url === '/__dipstick/unsaved' && req.method === 'PUT') {
            const body = await readBody(req)
            await writeFile(unsavedFile, body.endsWith('\n') ? body : `${body}\n`)
            res.statusCode = 204
            res.end()
            return
          }
          res.statusCode = 405
          res.end()
        } catch {
          res.statusCode = 500
          res.end('The car file could not be read or saved.')
        }
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), localCar()],
  server: { host: '127.0.0.1' },
  build: { chunkSizeWarningLimit: 1200 },
})
