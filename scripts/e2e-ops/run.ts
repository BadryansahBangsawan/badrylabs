/**
 * `bun run e2e:ops --catatkerja <repository> --catatsaldo <repository>`
 *
 * hq against the real local servers of both apps: reads, every action, the restore rehearsal and
 * the outside check. Also `CATATKERJA_DIR` and `CATATSALDO_DIR`. Ports 5370 to 5374.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const root = join(import.meta.dirname, '../..')
const { values, positionals } = parseArgs({
  options: {
    catatkerja: { type: 'string', default: process.env.CATATKERJA_DIR },
    catatsaldo: { type: 'string', default: process.env.CATATSALDO_DIR },
  },
  allowPositionals: true,
})

const needs = {
  catatkerja: ['CatatKerja', 'workers/api'],
  catatsaldo: ['CatatSaldo', 'server'],
} as const

const problems = Object.entries(needs).flatMap(([name, [title, folder]]) => {
  const path = values[name as keyof typeof needs]
  if (!path) return [`${title} is missing: pass --${name} <repository>.`]
  const worker = resolve(path, folder)
  if (!existsSync(join(worker, 'wrangler.jsonc'))) {
    return [`${title} is missing: no ${folder}/wrangler.jsonc in ${resolve(path)}.`]
  }
  if (
    !existsSync(join(worker, 'src/ops-actions.ts')) &&
    !existsSync(join(worker, 'src/lib/ops-actions.ts'))
  ) {
    return [`${title} has no ops actions in ${resolve(path)}: check out feat/ops-actions.`]
  }
  if (!existsSync(join(worker, 'node_modules/.bin/wrangler'))) {
    return [`${title} has no dependencies: install them in ${resolve(path)}.`]
  }
  return []
})
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}

const dir = mkdtempSync(join(tmpdir(), 'e2e-ops-'))
let status = 1
try {
  const done = spawnSync(
    'bunx',
    [
      '--no-install',
      'vitest',
      'run',
      '--config',
      'scripts/e2e-ops/vitest.config.ts',
      ...positionals,
    ],
    {
      cwd: root,
      stdio: 'inherit',
      env: {
        ...process.env,
        E2E_DIR: dir,
        CATATKERJA_DIR: resolve(values.catatkerja as string),
        CATATSALDO_DIR: resolve(values.catatsaldo as string),
      },
    },
  )
  status = done.status ?? 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
process.exit(status)
