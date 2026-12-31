import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  type Built,
  buildProblem,
  notesFor,
  SIGNER,
  versionIn,
  versionProblem,
} from './release-android'

const android = (name: string) =>
  readFileSync(join(import.meta.dirname, '../apps/android', name), 'utf8')

describe('the version', () => {
  it('that is set now has its notes', () => {
    const { versionCode, versionName } = versionIn(android('gradle.properties'))
    expect(versionCode).toBeGreaterThan(0)
    const notes = notesFor(versionName, JSON.parse(android('release-notes.json')))
    expect(notes.id).toHaveLength(notes.en.length)
  })

  it('needs notes in both languages, short enough for a phone', () => {
    expect(() => notesFor('1.0.1', {})).toThrow('1.0.1')
    expect(() => notesFor('1.0.1', { '1.0.1': { id: ['Satu'] } })).toThrow()
    expect(() => notesFor('1.0.1', { '1.0.1': { id: ['a'.repeat(101)], en: ['a'] } })).toThrow()
  })

  it('is not older than what hq asks for, or no phone could sign in', () => {
    const file = join(import.meta.dirname, '../apps/hq/src/server/app-version.ts')
    const minimum = Number(readFileSync(file, 'utf8').match(/MIN_APP_VERSION = (\d+)/)?.[1])
    expect(minimum).toBeLessThanOrEqual(versionIn(android('gradle.properties')).versionCode)
  })

  it('follows the one that is out, in number and in name', () => {
    const live = { versionCode: 9, versionName: '1.9.0' }
    expect(versionProblem({ versionCode: 1, versionName: '1.0.0' }, null)).toBeNull()
    expect(versionProblem({ versionCode: 10, versionName: '1.10.0' }, live)).toBeNull()
    expect(versionProblem({ versionCode: 9, versionName: '1.10.0' }, live)).toContain('1.9.0')
    expect(versionProblem({ versionCode: 10, versionName: '1.9.0' }, live)).toContain('1.9.0')
    expect(versionProblem({ versionCode: 10, versionName: '1.8.9' }, live)).toContain('1.9.0')
  })
})

describe('the build', () => {
  const wanted = { versionCode: 2, versionName: '1.1.0' }
  const signedBy = (digest: string) => `Signer #1 certificate SHA-256 digest: ${digest}\n`
  const good: Built = {
    ...wanted,
    applicationId: 'com.badrylabs.hq',
    certificates: signedBy(SIGNER),
  }

  it('goes out when it is the app, this version, and signed with its key', () => {
    expect(buildProblem(good, wanted)).toBeNull()
  })

  it.each<[string, Partial<Built>]>([
    ['another app', { applicationId: 'com.badrylabs.hq.dev' }],
    ['another version', { versionCode: 1 }],
    ['another key', { certificates: signedBy('0'.repeat(64)) }],
    ['a second key', { certificates: signedBy(SIGNER) + signedBy('0'.repeat(64)) }],
    ['no key', { certificates: '' }],
  ])('stays here with %s', (_, change) => {
    expect(buildProblem({ ...good, ...change }, wanted)).toBeTruthy()
  })
})
