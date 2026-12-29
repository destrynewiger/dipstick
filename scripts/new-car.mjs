import { cp, access } from 'node:fs/promises'
import { constants } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const root = process.env.DIPSTICK_ROOT || process.cwd()
const dest = path.join(root, 'my-car')
const src = path.join(repo, 'car-template')

try {
  await access(dest, constants.F_OK)
  console.error('A car folder already exists at my-car. Nothing was changed.')
  process.exit(1)
} catch (err) {
  if (err && err.code !== 'ENOENT') throw err
}

await cp(src, dest, { recursive: true, errorOnExist: true, force: false })
console.log('Created my-car. Put the owner\'s manual in my-car/manual, then ask Claude to set up the car.')
