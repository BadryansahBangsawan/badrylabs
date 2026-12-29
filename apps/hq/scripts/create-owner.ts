/**
 * Creates the one owner of hq. Run it once per database:
 *
 *   bun run owner:create --local            (the database of `bun dev`)
 *   BETTER_AUTH_SECRET=... bun run owner:create --remote
 *
 * The secret must be the one the Worker has, or the second step cannot be decrypted. Name,
 * email and password are asked for, or read from OWNER_NAME, OWNER_EMAIL and OWNER_PASSWORD.
 * The `otpauth:` address and the recovery codes are printed once and stored nowhere else.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { parseArgs, parseEnv } from 'node:util'
import { DATABASE } from '../../../packages/db/src/database'
import { ownerStatements, type Statement } from '../src/server/auth/owner'

const app = join(import.meta.dirname, '..')

const { values: flags } = parseArgs({
  options: {
    local: { type: 'boolean' },
    remote: { type: 'boolean' },
    'persist-to': { type: 'string', default: join(app, '.cloudflare/state') },
  },
})

function stop(message: string): never {
  console.error(message)
  process.exit(1)
}

function ask(question: string, hidden = false): Promise<string> {
  let muted = false
  const output = new Writable({
    write(chunk, _, done) {
      if (!muted) process.stdout.write(chunk)
      done()
    },
  })
  const line = createInterface({ input: process.stdin, output, terminal: true })
  return new Promise((resolve) => {
    line.question(`${question}: `, (answer) => {
      line.close()
      if (hidden) process.stdout.write('\n')
      resolve(answer)
    })
    muted = hidden
  })
}

/** `raw` rather than `query`, which has no local form. Rows come back as arrays. */
function sql(batch: Statement[]): unknown[][][] {
  const target = flags.local ? ['--local', '--persist-to', flags['persist-to']] : []
  const run = spawnSync(
    'bunx',
    [
      '--no-install',
      'cf',
      'd1',
      'raw',
      DATABASE.id,
      '--batch',
      JSON.stringify(batch),
      '--quiet',
      ...target,
    ],
    { cwd: app, encoding: 'utf8' },
  )
  // The command line holds the password hash, so only cf's own words are shown.
  if (run.status !== 0) stop(run.stderr || 'cf d1 raw failed')
  const answer = JSON.parse(run.stdout)
  const results: { results: { rows: unknown[][] } }[] = Array.isArray(answer)
    ? answer
    : answer.result
  return results.map((result) => result.results.rows)
}

const ownerId = () => sql([{ sql: 'select "id" from "user"', params: [] }])[0]?.[0]?.[0]

if (flags.local === flags.remote) stop('Pass either --local or --remote.')

const devVars = join(app, '.dev.vars')
const secret =
  process.env.BETTER_AUTH_SECRET ||
  (flags.local && existsSync(devVars)
    ? parseEnv(readFileSync(devVars, 'utf8')).BETTER_AUTH_SECRET
    : undefined)
if (!secret || secret.length < 32) {
  stop('BETTER_AUTH_SECRET is missing or shorter than 32 characters.')
}

if (ownerId()) stop('This database already has its owner. Nothing changed.')

const name = process.env.OWNER_NAME || (await ask('Name'))
const email = process.env.OWNER_EMAIL || (await ask('Email'))
const password = process.env.OWNER_PASSWORD || (await ask('Password (12 or more)', true))

const owner = await ownerStatements({ name, email, password }, secret)
sql(owner.statements)
if (ownerId() !== owner.userId) stop('The owner was not written.')

console.log(`
Owner created.

1. Add this to an authenticator app (it takes the address as typed or as a QR code):
   ${owner.totpUri}

2. Keep these recovery codes offline. Each one works once.
   ${owner.recoveryCodes.join('\n   ')}
`)
