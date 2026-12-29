/**
 * Applies the migrations to the local D1 that `bun dev` of hq uses (`apps/hq/.cloudflare/state`).
 * `--persist-to <dir>` picks another state directory, e.g. for trying a restore.
 */
import { DATABASE } from '../src/database'

const root = `${import.meta.dir}/..`
const flag = process.argv.indexOf('--persist-to')
const state = flag === -1 ? '../../apps/hq/.cloudflare/state' : process.argv[flag + 1]
if (!state) throw new Error('--persist-to needs a directory')

const run = Bun.spawnSync(
  [
    'bunx',
    '--no-install',
    'cf',
    'd1',
    'migrations',
    'apply',
    DATABASE.id,
    '--local',
    '--dir',
    'migrations',
    '--persist-to',
    state,
  ],
  { cwd: root, stdio: ['inherit', 'inherit', 'inherit'] },
)
process.exit(run.exitCode)
