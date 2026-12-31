/**
 * Releases the Android app: `bun scripts/release-android.ts`, on a clean and pushed `main`.
 *
 * The app is in no store. It asks hq for the newest version and installs it itself, so a release is
 * a signed APK in the bucket `badrylabs-releases` and, once that file has come back unharmed
 * through hq, the entry that offers it. `--check` stops before anything is uploaded.
 *
 * The key is `~/.badrylabs/hq-release.jks`, its password is in the Keychain.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  type AndroidRelease,
  AndroidReleases,
  ReleaseNotes,
} from '../packages/contract/src/release'

const ROOT = join(import.meta.dirname, '..')
const ANDROID = join(ROOT, 'apps/android')
const HQ = 'https://hq.badrylabs.com'
const PACKAGE = 'com.badrylabs.hq'
const BUCKET = 'badrylabs-releases'
const ACCOUNT = 'affb450d746e53150028bb763b2f640c'
const WRANGLER = 'wrangler@4.138.0'
const KEYCHAIN = 'badrylabs-hq-keystore'
/** SHA-256 of the certificate. A phone refuses an update that somebody else signed. */
export const SIGNER = '31a4654b6c3ce1c3f3facadcbd2e6cca648ae1a98086d442d790bbbad0974d0a'

export interface Version {
  versionCode: number
  versionName: string
}

/** The two lines in `gradle.properties` that say which version this is. */
export function versionIn(properties: string): Version {
  const value = (name: string) => properties.match(new RegExp(`^hq\\.${name}=(.+)$`, 'm'))?.[1]
  return { versionCode: Number(value('versionCode')), versionName: value('versionName') ?? '' }
}

export function notesFor(versionName: string, all: Record<string, unknown>): ReleaseNotes {
  const notes = ReleaseNotes.safeParse(all[versionName])
  if (notes.success) return notes.data
  throw new Error(
    `release-notes.json needs one to three lines in id and en for ${versionName}, each at most 100 characters.`,
  )
}

const parts = (name: string) => name.split('.').map(Number)
function newer(a: string, b: string): boolean {
  const [x, y] = [parts(a), parts(b)]
  const i = x.findIndex((part, at) => part !== y[at])
  return i >= 0 && (x[i] ?? 0) > (y[i] ?? 0)
}

/** Why this version cannot follow the one that phones have now. */
export function versionProblem(next: Version, live: Version | null): string | null {
  if (!live) return null
  if (next.versionCode <= live.versionCode || !newer(next.versionName, live.versionName)) {
    return `${next.versionName} (${next.versionCode}) does not follow ${live.versionName} (${live.versionCode}), which is out. Raise both lines in apps/android/gradle.properties.`
  }
  return null
}

export interface Built extends Version {
  applicationId: string
  /** What `apksigner verify --print-certs` says. */
  certificates: string
}

/** Why the file that was built must not go to a phone. */
export function buildProblem(built: Built, wanted: Version): string | null {
  if (built.applicationId !== PACKAGE) return `The build is ${built.applicationId}, not ${PACKAGE}.`
  if (built.versionCode !== wanted.versionCode || built.versionName !== wanted.versionName) {
    return `The build says ${built.versionName} (${built.versionCode}).`
  }
  const signers = [...built.certificates.matchAll(/certificate SHA-256 digest: ([0-9a-f]{64})/g)]
  if (signers.length === 0 || signers.some(([, digest]) => digest !== SIGNER)) {
    return 'The build is not signed with the key of the app.'
  }
  return null
}

const say = (text: string) => console.log(`· ${text}`)
const ask = (program: string, args: string[], cwd = ROOT) =>
  execFileSync(program, args, { cwd, encoding: 'utf8' }).trim()
const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')

function stopUnlessPushed() {
  ask('git', ['fetch', '-q', 'origin', 'main'])
  if (ask('git', ['status', '--porcelain'])) throw new Error('There is work that is not committed.')
  if (ask('git', ['rev-parse', 'HEAD']) !== ask('git', ['rev-parse', 'origin/main'])) {
    throw new Error('This is not origin/main. A release is built from what everybody can see.')
  }
}

function build(): { file: string; built: Built } {
  const password = ask('security', ['find-generic-password', '-s', KEYCHAIN, '-w'])
  execFileSync('./gradlew', [':app:assembleRelease', '-q'], {
    cwd: ANDROID,
    stdio: 'inherit',
    env: {
      ...process.env,
      HQ_KEYSTORE: join(homedir(), '.badrylabs/hq-release.jks'),
      HQ_KEYSTORE_PASSWORD: password,
      HQ_KEY_ALIAS: 'hq',
      HQ_KEY_PASSWORD: password,
    },
  })
  const folder = join(ANDROID, 'app/build/outputs/apk/release')
  const { applicationId, elements } = JSON.parse(
    readFileSync(join(folder, 'output-metadata.json'), 'utf8'),
  )
  const [{ versionCode, versionName, outputFile }] = elements
  const file = join(folder, outputFile)
  const tools = join(process.env.ANDROID_HOME ?? '', 'build-tools')
  const newest = readdirSync(tools).sort().at(-1) ?? ''
  const certificates = ask(join(tools, newest, 'apksigner'), ['verify', '--print-certs', file])
  return { file, built: { applicationId, versionCode, versionName, certificates } }
}

function put(key: string, file: string, type: string) {
  const args = ['r2', 'object', 'put', `${BUCKET}/${key}`, '--file', file, '--content-type', type]
  execFileSync('bunx', [WRANGLER, ...args, '--remote'], {
    cwd: tmpdir(),
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACCOUNT },
  })
}

async function live(): Promise<AndroidReleases> {
  const answer = await fetch(`${HQ}/api/android/release`)
  if (!answer.ok) throw new Error(`hq answers ${answer.status} about the newest version.`)
  return AndroidReleases.parse(await answer.json())
}

async function release(checkOnly: boolean) {
  const wanted = versionIn(readFileSync(join(ANDROID, 'gradle.properties'), 'utf8'))
  const notes = notesFor(
    wanted.versionName,
    JSON.parse(readFileSync(join(ANDROID, 'release-notes.json'), 'utf8')),
  )
  if (!checkOnly) stopUnlessPushed()
  const old = versionProblem(wanted, (await live()).newest)
  if (old) throw new Error(old)

  if (!existsSync(join(ANDROID, 'app/google-services.json'))) {
    say('There is no app/google-services.json, so this version gets no push messages')
  }
  say(`Building ${wanted.versionName} (${wanted.versionCode})`)
  const { file, built } = build()
  const wrong = buildProblem(built, wanted)
  if (wrong) throw new Error(wrong)
  const data = readFileSync(file)
  const sum = sha256(data)
  say(`${(data.length / 1e6).toFixed(1)} MB, signed with the key of the app: ${file}`)
  if (checkOnly) return

  put(`android/${wanted.versionCode}.apk`, file, 'application/vnd.android.package-archive')
  // Through hq, as a phone gets it, before any phone hears of it.
  const back = await fetch(`${HQ}/api/android/release/${wanted.versionCode}`)
  if (!back.ok || sha256(new Uint8Array(await back.arrayBuffer())) !== sum) {
    throw new Error('hq does not hand out the file that was uploaded. No phone was told about it.')
  }
  say('Uploaded, and it came back unharmed')

  const newest: AndroidRelease = {
    ...wanted,
    size: data.length,
    sha256: sum,
    notes,
    publishedAt: new Date().toISOString(),
  }
  const entry = join(mkdtempSync(join(tmpdir(), 'badrylabs-release-')), 'newest.json')
  writeFileSync(entry, JSON.stringify(newest))
  put('android/newest.json', entry, 'application/json')
  if ((await live()).newest?.sha256 !== sum) throw new Error('hq does not offer the new version.')
  say(`${wanted.versionName} is out: phones offer it within three hours, or at the next start`)
}

if (import.meta.main) {
  try {
    await release(process.argv.includes('--check'))
  } catch (error) {
    console.error(`✗ ${error instanceof Error ? error.message : error}`)
    process.exit(1)
  }
}
