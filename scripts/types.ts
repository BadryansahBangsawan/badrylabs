/** Type-checks every workspace that has sources, side by side. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { runAll, type Task } from './parallel'

const workspaces = ['apps', 'packages'].flatMap((root) =>
  readdirSync(root).map((name) => join(root, name)),
)

const tasks: Task[] = workspaces
  .filter((dir) => existsSync(join(dir, 'src')))
  .map((dir) => ({
    name: dir,
    // An app's bindings are typed from its cloudflare.config.ts, so generate them first.
    command: existsSync(join(dir, 'cloudflare.config.ts'))
      ? ['sh', '-c', 'cf workers types >/dev/null && tsc -p .']
      : ['tsc', '-p', '.'],
    cwd: dir,
  }))

tasks.push({ name: 'scripts', command: ['tsc', '-p', 'scripts'] })

if ((await runAll(tasks)).length > 0) process.exit(1)
