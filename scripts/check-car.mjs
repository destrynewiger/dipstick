import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { explainGarage } from './garage.mjs'

const root = process.env.DIPSTICK_ROOT || process.cwd()
const file = path.join(root, 'my-car', 'garage.json')

let text
try {
  text = await readFile(file, 'utf8')
} catch {
  console.error('There is no my-car/garage.json. Run npm run new-car first.')
  process.exit(1)
}

const errors = explainGarage(text)
if (errors.length) {
  for (const line of errors) console.error(line)
  process.exit(1)
}
console.log('The car file looks complete.')
