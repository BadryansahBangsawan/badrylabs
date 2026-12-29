/**
 * Creates the one owner of hq. Run it once per database:
 *
 *   bun run owner:create --local            (the database of `bun dev`)
 *   BETTER_AUTH_SECRET=... bun run owner:create --remote
 *
 * With `--reset` it is the way back in for that owner, after the phone or the password is lost:
 * a new password, authenticator and recovery codes, and every session ended. It goes on only
 * once the owner's email is typed. Nothing else in the database changes.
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
import { ownerStatements, resetStatements, type Statement } from '../src/server/auth/owner'
import { PASSWORD_MIN } from '../src/server/auth/password'

const app = join(import.meta.dirname, '..')

const { values: flags } = parseArgs({
  options: {
    local: { type: 'boolean' },
    remote: { type: 'boolean' },
    reset: { type: 'boolean' },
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

const askPassword = async (label: string) =>
  process.env.OWNER_PASSWORD || (await ask(`${label} (${PASSWORD_MIN} or more)`, true))

function print(title: string, totpUri: string, recoveryCodes: string[]) {
  console.log(`
${title}

1. Add this to an authenticator app (it takes the address as typed or as a QR code):
   ${totpUri}

2. Keep these recovery codes offline. Each one works once.
   ${recoveryCodes.join('\n   ')}
`)
}

async function create(secret: string) {
  if (ownerId()) stop('This database already has its owner. Nothing changed. See --reset.')

  const name = process.env.OWNER_NAME || (await ask('Name'))
  const email = process.env.OWNER_EMAIL || (await ask('Email'))
  const password = await askPassword('Password')

  const owner = await ownerStatements({ name, email, password }, secret)
  sql(owner.statements)
  if (ownerId() !== owner.userId) stop('The owner was not written.')
  print('Owner created.', owner.totpUri, owner.recoveryCodes)
}

async function reset(secret: string) {
  const [row] = sql([{ sql: 'select "id", "email", "name" from "user"', params: [] }])[0] ?? []
  if (!row) stop('This database has no owner yet. Run it without --reset.')
  const [userId, email, name] = row.map(String) as [string, string, string]

  // Typed every time, never read from the environment.
  const typed = await ask("Type the owner's email to reset the account")
  if (typed.trim().toLowerCase() !== email) stop('That is not the email. Nothing changed.')
  const password = await askPassword('New password')
  if (password.length < PASSWORD_MIN) stop('The password is too short. Nothing changed.')

  const next = await resetStatements({ userId, email, name, password }, secret)
  sql(next.statements)
  const [written] = sql([{ sql: 'select "password" from "account"', params: [] }])[0] ?? []
  if (written?.[0] !== next.passwordHash) stop('The reset was not written.')
  print('Owner reset. Every device is signed out.', next.totpUri, next.recoveryCodes)
}

await (flags.reset ? reset(secret) : create(secret))
