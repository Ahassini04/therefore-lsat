/**
 * npm run bank: compile content/*.txt into src/data/bank.json (git-ignored, rebuilt on every dev/build).
 * Prints a summary and any problems; exits 1 if a question is malformed.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile, summary } from './bank-compiler.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dir = join(root, 'content')
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.txt'))
  .sort()
  .map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }))

const res = compile(files)
mkdirSync(join(root, 'src', 'data'), { recursive: true })
writeFileSync(join(root, 'src', 'data', 'bank.json'), JSON.stringify({ questions: res.questions, passages: res.passages }))

console.log(summary(res))
if (process.argv.includes('--verbose')) for (const w of res.warnings) console.warn('warning:', w)
else if (res.warnings.length) console.warn(`${res.warnings.length} warnings (run "npm run bank -- --verbose" to list them)`)
for (const e of res.errors) console.error('ERROR:', e)
if (res.errors.length) process.exit(1)
