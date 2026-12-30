import { OpsAction, OverviewEvent } from '@badrylabs/contract'
import { describe, expect, it } from 'vitest'
import { sentenceOf } from '../src/lib/history'

const sources = Object.values(
  import.meta.glob<string>('../src/server/**/*.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
).join('\n')

/** Names the server writes into the log, wherever it writes them. */
const written = [
  ...sources.matchAll(/action: '([\w.]+)'/g),
  // Also inside SQL and lists.
  ...sources.matchAll(/'((?:account|organization|security|settings|site|story)\.[\w.]+)'/g),
].map(([, name]) => name as string)

const actions = [
  ...new Set([
    ...written,
    ...OpsAction.options.map(({ shape }) => shape.action.value),
    ...OverviewEvent.shape.kind.options,
    'new_story',
    'job_failed',
  ]),
]

const row = (action: string, result: 'ok' | 'failed' = 'ok') => ({
  ...{ id: 'a', source: 'audit' as const, at: '2026-12-08T20:12:00Z', actor: 'owner' as const },
  ...{ app: null, target: null, label: null, action, result },
})

describe('the words of the history', () => {
  it('finds what the server writes', () => {
    expect(actions).toEqual(
      expect.arrayContaining(['settings.save', 'story.delete', 'security.password', 'down']),
    )
  })

  it.each(actions)('has words for %s', (action) => {
    for (const result of ['ok', 'failed'] as const) {
      const words = sentenceOf(row(action, result))
      expect(words).not.toBe(action)
      expect(words).toMatch(/^[A-Z]/)
    }
  })

  it.each(OpsAction.options.map(({ shape }) => shape.action.value))(
    'does not call an unanswered %s done or failed',
    (action) => {
      const words = sentenceOf({ ...row(action), result: 'pending' })
      expect(words).toMatch(/^Me.+: hasil belum diketahui$/)
    },
  )

  it.each(['moon.land', 'constructor', '__proto__', 'toString'])('shows %s as it is', (action) => {
    expect(sentenceOf(row(action))).toBe(action)
  })
})
