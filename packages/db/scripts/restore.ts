/**
 * Restores a nightly export into an empty D1 database.
 *
 *   bun scripts/restore.ts <backup.json.gz> [--persist-to <dir> | --remote]
 *
 * Without `--remote` it fills a local database (default: the one `bun dev` of hq uses). It applies
 * the migrations first and refuses a database that already holds rows.
 */
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { DATABASE } from '../src/database'
import { type Backup, checkBackup, restoreStatements } from '../src/restore'

const [file, ...flags] = process.argv.slice(2)
if (!file || file.startsWith('--')) throw new Error('Usage: restore.ts <backup.json.gz>')
const remote = flags.includes('--remote')
const at = flags.indexOf('--persist-to')
const state = at === -1 ? '../../apps/hq/.cloudflare/state' : flags[at + 1]
if (!state) throw new Error('--persist-to needs a directory')
const where = remote ? [] : ['--local', '--persist-to', state]

// Read and checked in full before the database is touched. `gunzipSync` also checks the length and
// checksum at the end of the file, so a cut-off download does not pass.
function read(path: string): Backup {
  let value: unknown
  try {
    value = JSON.parse(gunzipSync(readFileSync(path)).toString())
  } catch (error) {
    throw new Error(`Backup refused: ${path} cannot be read, it may be cut off or empty.`, {
      cause: error,
    })
  }
  return checkBackup(value)
}
const backup = read(file)

function cf(...args: string[]): string {
  const run = Bun.spawnSync(['bunx', '--no-install', 'cf', 'd1', ...args, ...where], {
    cwd: `${import.meta.dir}/..`,
    stderr: 'inherit',
  })
  if (run.exitCode !== 0) throw new Error(`cf d1 ${args[0]} failed: ${run.stdout}`)
  return run.stdout.toString()
}
// `raw`, not `query`: only `raw` works on a local database.
const query = (sql: string) => cf('raw', DATABASE.id, '--sql', sql)

cf('migrations', 'apply', DATABASE.id, '--dir', 'migrations')

const counts = backup.tables
  .map(({ name }) => `(SELECT count(*) FROM "${name}") AS "${name}"`)
  .join(', ')
const countRows = () => {
  const answer = JSON.parse(query(`SELECT ${counts}`))
  const { columns, rows } = (Array.isArray(answer) ? answer[0] : answer.result[0]).results as {
    columns: string[]
    rows: number[][]
  }
  return Object.fromEntries(columns.map((column, i) => [column, rows[0]?.[i] ?? 0]))
}
if (Object.values(countRows()).some((count) => count > 0)) {
  throw new Error('The database already holds rows; restore only into an empty one.')
}

// D1 takes at most 100 KB of SQL at a time.
let chunk: string[] = []
let size = 0
const flush = () => {
  if (chunk.length > 0) query(chunk.join(';\n'))
  chunk = []
  size = 0
}
for (const statement of restoreStatements(backup)) {
  const bytes = Buffer.byteLength(statement) + 2
  if (size + bytes > 90_000) flush()
  chunk.push(statement)
  size += bytes
}
flush()

const restored = countRows()
for (const { name, rows } of backup.tables) {
  console.log(`${name}: ${restored[name]} of ${rows.length}`)
  if (restored[name] !== rows.length) process.exitCode = 1
}
