import { afterEach, describe, expect, it, vi } from 'vitest'
import { withDownloads } from '../src/server/download'

const REPO = 'https://github.com/BadryansahBangsawan/pairdraw/releases'
const app = withDownloads(() => new Response('page'))
const ask = (path: string, method = 'GET') =>
  app(new Request(`https://badrylabs.com${path}`, { method }))
const github = (answer: () => Response | Promise<Response>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => answer())
const newest = (tag: string) =>
  github(() => new Response(null, { status: 302, headers: { location: `${REPO}/tag/${tag}` } }))

afterEach(() => vi.restoreAllMocks())

describe('downloads of Pairdraw', () => {
  it.each([
    ['mac', 'Pairdraw_1.2.3_aarch64.dmg'],
    ['mac-intel', 'Pairdraw_1.2.3_x64.dmg'],
    ['windows', 'Pairdraw_1.2.3_x64-setup.exe'],
    ['linux', 'Pairdraw_1.2.3_amd64.AppImage'],
  ])('leads %s to its file of the newest release', async (system, file) => {
    newest('v1.2.3')
    const response = await ask(`/unduh/pairdraw/${system}`)
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(`${REPO}/download/v1.2.3/${file}`)
    expect(response.headers.get('x-robots-tag')).toContain('noindex')
  })

  it.each([
    ['gives an error', () => Promise.reject(new Error('down'))],
    ['answers something else', () => new Response('busy', { status: 503 })],
    [
      'names a tag that is no version',
      () => new Response(null, { status: 302, headers: { location: `${REPO}/tag/../../evil` } }),
    ],
  ])('leads to the list when GitHub %s', async (_, answer) => {
    github(answer)
    expect((await ask('/unduh/pairdraw/windows')).headers.get('location')).toBe(`${REPO}/latest`)
  })

  it('leaves every other address to the pages, and asks GitHub nothing', async () => {
    const asked = newest('v1.2.3')
    for (const path of [
      '/pairdraw',
      '/unduh/pairdraw',
      '/unduh/pairdraw/amiga',
      '/unduh/pairdraw/constructor',
      '/unduh/awet/mac',
    ])
      expect(await (await ask(path)).text()).toBe('page')
    expect(await (await ask('/unduh/pairdraw/mac', 'POST')).text()).toBe('page')
    expect(asked).not.toHaveBeenCalled()
  })
})
