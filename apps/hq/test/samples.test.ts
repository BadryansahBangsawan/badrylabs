import { Overview, Site, StoriesPage } from '@badrylabs/contract'
import { describe, expect, it } from 'vitest'
import { ApiFailure, readAnswer } from '../src/data/answer'
import { SAMPLE_NAMES, sampleAnswer, sampleOverview } from '../src/data/samples'
import { APP_SLUGS } from '../src/lib/apps'
import { readSearch } from '../src/lib/search'

const now = Date.parse('2026-12-29T12:45:00Z')

describe('sample answers', () => {
  it.each([undefined, 'mati', 'pertama', 'panjang', 'tanpa-play'])(
    '%s follows the contract',
    (name) => {
      for (const app of [null, ...APP_SLUGS]) {
        for (const days of [7, 30, 90]) {
          const answer = sampleOverview({ app, days }, name, now)
          expect(Overview.parse(answer)).toEqual(answer)
          expect([0, days]).toContain(answer.line.length)
        }
      }
    },
  )

  it.each(['pairdraw', 'awet', 'catatberkas'] as const)('%s has no user number', (app) => {
    const answer = sampleOverview({ app, days: 30 }, undefined, now)
    expect(answer.headline.activeThisWeek).toBeNull()
    expect(answer.line).toEqual([])
  })

  it('names every special day once', () => expect(new Set(SAMPLE_NAMES).size).toBe(7))
})

describe('the sample site', () => {
  it.each([undefined, 'pertama', 'panjang'])('%s follows the contract', async (name) => {
    const read = async (path: string) => (await sampleAnswer(path, name, now)).json()
    const site = await read('/api/v1/site')
    expect(Site.parse(site)).toEqual(site)
    const stories = await read('/api/v1/stories?pageSize=5&state=new')
    expect(StoriesPage.parse(stories)).toEqual(stories)
  })
})

describe('reading an answer', () => {
  it('turns the error shape into a failure with its code', async () => {
    const answer = await sampleAnswer('/api/v1/overview?days=30', 'gagal', now)
    const failure = await readAnswer(answer).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(ApiFailure)
    expect(failure).toMatchObject({ status: 500, code: 'internal' })
  })

  it('survives an answer that is not JSON', async () => {
    const page = new Response('<h1>502</h1>', { status: 502 })
    await expect(readAnswer(page)).rejects.toMatchObject({ status: 502, code: null })
  })
})

describe('the address', () => {
  it('keeps filters and drops the rest', () => {
    expect(readSearch({ app: 'catatkerja', days: '90', x: 1 })).toEqual({
      app: 'catatkerja',
      days: 90,
    })
    expect(readSearch({ days: 30 })).toEqual({})
    expect(readSearch({ days: 12, app: '' })).toEqual({})
  })
})
