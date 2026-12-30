import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function commit(): string {
  const sha =
    process.env.GITHUB_SHA ??
    execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  return sha.slice(0, 12)
}

/** Vite `define` entries that stamp an app with its version and commit. */
export function buildDefines(appDir: string): Record<string, string> {
  const { version } = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'))
  return {
    __APP_VERSION__: JSON.stringify(version),
    __APP_COMMIT__: JSON.stringify(commit()),
  }
}
