import AxeBuilder from '@axe-core/playwright'
import type { Site, StoriesPage } from '@badrylabs/contract'
import type { Page } from '@playwright/test'
import { SampleSite } from '../../src/data/samples-site'
import { expect, test } from './fixtures'

interface Call {
  method: string
  path: string
  body: unknown
}

/** The API of an invented site: it keeps what is changed and what was asked. */
async function serve(page: Page, name?: string) {
  const site = new SampleSite(name, Date.now())
  const calls: Call[] = []
  const state = {
    calls,
    /** Answers the next matching call with an error instead. */
    fail: '' as string,
    /** Holds the matching calls until it is resolved. */
    hold: null as { path: string; until: Promise<void> } | null,
    writes: () => calls.filter((call) => call.method !== 'GET'),
    site: () => site.answer('GET', '/api/v1/site', undefined, Date.now()).json as Site,
    stories: () =>
      (
        site.answer('GET', '/api/v1/stories?pageSize=100', undefined, Date.now())
          .json as StoriesPage
      ).items,
  }
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const { pathname, search } = new URL(request.url())
    const call = {
      method: request.method(),
      path: pathname + search,
      body: request.postDataJSON() as unknown,
    }
    calls.push(call)
    if (state.hold && pathname === state.hold.path) await state.hold.until
    if (state.fail && `${call.method} ${pathname}` === state.fail) {
      return route.fulfill({
        status: 500,
        json: { error: { code: 'internal', message: 'Server lagi bermasalah.' } },
      })
    }
    const { status, json } = site.answer(call.method, call.path, call.body, Date.now())
    return route.fulfill({ status, json })
  })
  return state
}

const open = async (page: Page, search = '') => {
  await page.goto(`/situs${search}`)
  await expect(page.getByRole('heading', { name: 'Aplikasi di situs' })).toBeVisible()
}

const apps = (page: Page) => page.getByRole('region', { name: 'Aplikasi di situs' })
const stories = (page: Page) => page.getByRole('region', { name: 'Cerita masuk' })
const handle = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^Pindahkan ${name}`) })

async function expectOrder(page: Page, names: string[]) {
  await expect(apps(page).getByRole('listitem').getByRole('link')).toHaveText(
    names.map((name) => new RegExp(`^${name}`)),
  )
}

const savedOrder = (site: Site) => site.draft.apps.map(({ slug, order }) => `${order} ${slug}`)

test.describe('the order of the apps', () => {
  // The whole list is in view above the dock, so the mouse can reach every row.
  test.use({ viewport: { width: 1440, height: 1100 } })

  test('moves with the mouse and is saved once', async ({ page }) => {
    const api = await serve(page)
    await open(page)
    const from = await handle(page, 'Awet').boundingBox()
    const to = await handle(page, 'CatatSaldo').boundingBox()
    if (!from || !to) throw new Error('no handles')
    const x = from.x + from.width / 2
    await page.mouse.move(x, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(x, to.y + to.height / 2, { steps: 8 })
    await page.mouse.up()
    await expectOrder(page, ['CatatKerja', 'Awet', 'CatatSaldo', 'CatatBerkas', 'Pairdraw'])
    await expect(page.getByText('Awet pindah ke tempat 2 dari 5')).toBeAttached()
    await expect(page.getByRole('button', { name: 'Terbitkan 1 perubahan' })).toBeVisible()
    expect(api.writes()).toHaveLength(1)
    expect(savedOrder(api.site())).toEqual([
      '0 catatkerja',
      '1 awet',
      '2 catatsaldo',
      '3 catatberkas',
      '4 pairdraw',
    ])
  })

  test('moves with the arrow keys, keeps the focus and says the place', async ({ page }) => {
    const api = await serve(page)
    await open(page)
    await handle(page, 'CatatKerja').focus()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expectOrder(page, ['CatatSaldo', 'CatatBerkas', 'CatatKerja', 'Pairdraw', 'Awet'])
    await expect(handle(page, 'CatatKerja')).toBeFocused()
    await expect(page.getByText('CatatKerja pindah ke tempat 3 dari 5')).toBeAttached()
    await expect.poll(() => savedOrder(api.site())[2]).toBe('2 catatkerja')
    expect(api.writes()).toHaveLength(2)
  })

  test('goes back and says so when it cannot be saved', async ({ page }) => {
    const api = await serve(page)
    await open(page)
    api.fail = 'PUT /api/v1/site'
    await handle(page, 'CatatKerja').press('ArrowDown')
    await expect(page.getByText('Urutannya nggak kesimpan. Coba geser lagi.')).toBeVisible()
    await expectOrder(page, ['CatatKerja', 'CatatSaldo', 'CatatBerkas', 'Pairdraw', 'Awet'])
  })
})

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('an app moves with a finger, or with buttons after a tap', async ({ page }) => {
    const api = await serve(page)
    await open(page)
    const grip = handle(page, 'Pairdraw')
    await grip.scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollBy(0, 400))
    const box = await grip.boundingBox()
    if (!box) throw new Error('no handle')
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const touch = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
      touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: at === undefined ? [] : [{ x, y: at }],
      })
    const scrolled = await page.evaluate(() => window.scrollY)
    await send('touchStart', y)
    for (let step = 1; step <= 8; step++) await send('touchMove', y - step * 8)
    // The finger rests before it lets go. Lifted while it moves it is a flick to Chromium, which on
    // Linux takes a tap within the next 150 ms for the one that stops the flick, and sends no click.
    for (let rest = 0; rest < 6; rest++) {
      await page.waitForTimeout(20)
      await send('touchMove', y - 64)
    }
    await send('touchEnd')
    await expectOrder(page, ['CatatKerja', 'CatatSaldo', 'Pairdraw', 'CatatBerkas', 'Awet'])
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)

    await grip.tap()
    await page.getByRole('button', { name: 'Naikkan Pairdraw' }).tap()
    await expectOrder(page, ['CatatKerja', 'Pairdraw', 'CatatSaldo', 'CatatBerkas', 'Awet'])
    await expect.poll(() => savedOrder(api.site())[1]).toBe('1 pairdraw')
  })
})

test.describe('the words of an app', () => {
  const title = (page: Page) => page.getByLabel('Judul, bahasa Indonesia')

  test('says at the field what is wrong and sends nothing', async ({ page }) => {
    const api = await serve(page)
    await open(page, '?edit=catatsaldo')
    await title(page).fill('')
    await page.getByLabel('Judul, bahasa Inggris').fill('x'.repeat(121))
    await page.getByLabel('Tautan').fill('http://contoh.id')
    await page.getByRole('button', { name: 'Terbitkan' }).click()
    await expect(title(page)).toHaveAccessibleDescription('Judulnya belum diisi')
    await expect(title(page)).toBeFocused()
    await expect(page.getByLabel('Judul, bahasa Inggris')).toHaveAccessibleDescription(
      'Paling panjang 120 huruf, ini 121',
    )
    await expect(page.getByLabel('Tautan')).toHaveAccessibleDescription(
      'Tautannya harus diawali https://',
    )
    expect(api.writes()).toEqual([])
  })

  test('asks before unsaved words are thrown away', async ({ page }) => {
    const api = await serve(page)
    await open(page)
    await apps(page).getByRole('link', { name: 'CatatSaldo' }).click()
    await title(page).fill('Satu bola')
    const question = page.getByRole('alertdialog', { name: 'Buang perubahanmu?' })

    await page.keyboard.press('Escape')
    await question.getByRole('button', { name: 'Lanjut ubah' }).click()
    await expect(title(page)).toHaveValue('Satu bola')

    await page.goBack()
    await question.getByRole('button', { name: 'Lanjut ubah' }).click()
    await expect(title(page)).toHaveValue('Satu bola')

    await page.getByRole('button', { name: 'Batal' }).click()
    await question.getByRole('button', { name: 'Buang perubahan' }).click()
    await expect(title(page)).toBeHidden()
    await expect(page).toHaveURL('/situs')
    await expect(apps(page).getByRole('link', { name: 'CatatSaldo' })).toBeFocused()
    expect(api.writes()).toEqual([])
  })

  test('closes without a question when nothing changed', async ({ page }) => {
    await serve(page)
    await open(page, '?edit=catatsaldo')
    await expect(page.getByRole('button', { name: 'Belum ada perubahan' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(title(page)).toBeHidden()
  })
})

test.describe('publishing', () => {
  test('names the changes, runs once, says it is live and goes back', async ({ page }) => {
    const api = await serve(page)
    await open(page, '?edit=catatsaldo')
    await page.getByRole('dialog').getByText('Tampil', { exact: true }).click()
    await page.getByLabel('Judul, bahasa Inggris').fill('One ball')
    await page.getByRole('button', { name: 'Terbitkan' }).click()

    const question = page.getByRole('alertdialog', { name: 'Terbitkan 2 perubahan?' })
    await expect(question.getByRole('listitem')).toHaveText([
      'CatatSaldo, StatusSegera jadi Tampil',
      'CatatSaldo, Judul InggrisOne ball',
    ])
    expect(api.writes()).toEqual([])

    let release = () => {}
    api.hold = {
      path: '/api/v1/site/publish',
      until: new Promise((resolve) => {
        release = resolve
      }),
    }
    await question.getByRole('button', { name: 'Terbitkan' }).dblclick()
    const busy = question.getByRole('button', { name: 'Lagi diterbitkan' })
    await expect(busy).toHaveAttribute('aria-disabled', 'true')
    await busy.click({ force: true })
    await page.keyboard.press('Escape')
    await expect(question).toBeVisible()
    release()

    const live = page.getByRole('dialog', { name: 'Versi 5 sudah tayang' })
    await expect(live).toBeVisible()
    expect(api.writes().map(({ method, path }) => `${method} ${path}`)).toEqual([
      'PUT /api/v1/site',
      'POST /api/v1/site/publish',
    ])
    await live.getByRole('button', { name: 'Tutup' }).click()
    await expect(page).toHaveURL('/situs')

    // No changes left: the button says which version visitors see.
    await page.getByRole('button', { name: 'Versi 5 tayang' }).click()
    await expect(page.getByText('Belum ada perubahan.')).toBeVisible()
    await page.getByRole('button', { name: 'Balik ke versi 4' }).click()
    await page
      .getByRole('alertdialog', { name: 'Balik ke versi 4?' })
      .getByRole('button', { name: 'Balik ke versi 4' })
      .click()
    await page
      .getByRole('dialog', { name: 'Versi 6 sudah tayang' })
      .getByRole('button', { name: 'Tutup' })
      .click()
    expect(api.site().published?.apps[1]?.title.en).toBe('One ball, one transaction')
    // The words stay in the draft.
    await expect(page.getByRole('button', { name: 'Terbitkan 2 perubahan' })).toBeVisible()
  })

  test('stays open with the reason when it fails', async ({ page }) => {
    const api = await serve(page)
    await open(page)
    await handle(page, 'CatatKerja').press('ArrowDown')
    await page.getByRole('button', { name: 'Terbitkan 1 perubahan' }).click()
    api.fail = 'POST /api/v1/site/publish'
    const question = page.getByRole('alertdialog')
    await question.getByRole('button', { name: 'Terbitkan' }).click()
    await expect(question.getByRole('alert')).toHaveText('Server badry.labs belum menjawab.')
    api.fail = ''
    await question.getByRole('button', { name: 'Terbitkan' }).click()
    await expect(page.getByRole('dialog', { name: 'Versi 5 sudah tayang' })).toBeVisible()
  })
})

test.describe('a story', () => {
  const row = (page: Page, name: string) => stories(page).getByRole('link', { name })
  const archive = (page: Page) => stories(page).getByRole('link', { name: 'Arsip', exact: true })
  const panel = (page: Page, name: string) => page.getByRole('dialog', { name })

  test('lives from new to deleted', async ({ page }) => {
    const api = await serve(page)
    await open(page)
    const state = () => api.stories().find((story) => story.id === 'sty_1')?.state
    await expect(row(page, '1 baru')).toBeVisible()
    await row(page, 'Baru Toko bangunan').click()

    // Opened: read, without asking for what the list already had.
    const story = panel(page, 'Cerita dari Toko bangunan, 3 cabang')
    await expect(story.getByText('Butuh stok yang nyambung antar cabang.')).toBeVisible()
    await expect.poll(state).toBe('read')
    expect(api.calls.filter(({ path }) => path.includes('sty_1'))).toHaveLength(1)

    // Answered: a prepared greeting in WhatsApp, nothing is sent from here.
    await page.context().route('https://wa.me/**', (route) => route.fulfill({ body: 'wa' }))
    const whatsapp = page.waitForEvent('popup')
    await story.getByRole('link', { name: 'Jawab lewat WhatsApp' }).click()
    const url = new URL((await whatsapp).url())
    expect(url.pathname).toBe('/6281200000001')
    expect(url.searchParams.get('text')).toContain('Halo Toko bangunan, 3 cabang')
    await expect.poll(state).toBe('answered')

    // Archived, back again, archived for good.
    await story.getByRole('button', { name: 'Arsipkan' }).click()
    await expect(story).toBeHidden()
    await expect.poll(state).toBe('archived')
    await page.getByRole('button', { name: 'Urungkan' }).click()
    await expect.poll(state).toBe('answered')
    await row(page, 'Toko bangunan').click()
    await story.getByRole('button', { name: 'Arsipkan' }).click()
    await archive(page).click()
    await expect(stories(page).getByRole('listitem')).toHaveCount(1)

    // Deleted after a question.
    await row(page, 'Toko bangunan').click()
    await story.getByRole('button', { name: 'Hapus cerita' }).click()
    const question = page.getByRole('alertdialog')
    await expect(question.getByRole('button', { name: 'Batal' })).toBeFocused()
    await question.getByRole('button', { name: 'Batal' }).click()
    expect(api.stories()).toHaveLength(3)
    await story.getByRole('button', { name: 'Hapus cerita' }).click()
    await question.getByRole('button', { name: 'Hapus cerita' }).click()
    await expect(page.getByText('Arsipnya masih kosong.')).toBeVisible()
    expect(api.stories().map(({ id }) => id)).toEqual(['sty_2', 'sty_3'])
  })

  test('shows markup and scripts as the letters they are', async ({ page }) => {
    const text =
      '<b>Halo</b> <script>window.jebol = 1</script><img src=x onerror="window.jebol = 2">'
    await serve(page)
    await page.route('**/api/v1/stories?**', (route) =>
      route.fulfill({
        json: {
          items: [
            {
              id: 'sty_x',
              name: '<i>Rina</i>',
              text,
              contact: '"><script>window.jebol = 3</script>',
              state: 'read',
              createdAt: new Date().toISOString(),
            },
          ],
          page: 1,
          pageSize: 5,
          total: 1,
          newCount: 0,
        },
      }),
    )
    await open(page)
    await row(page, 'Rina').click()
    const story = panel(page, 'Cerita dari <i>Rina</i>')
    await expect(story.getByText(text, { exact: true })).toBeVisible()
    await expect(story.locator('b, i, script, img')).toHaveCount(0)
    await expect(story.getByRole('link')).toHaveCount(0)
    expect(await page.evaluate(() => 'jebol' in window)).toBe(false)
  })

  test('is found by filter and page', async ({ page }) => {
    const api = await serve(page, 'panjang')
    await open(page)
    await expect(stories(page).getByText('1–5 dari 128')).toBeVisible()
    await row(page, 'Halaman berikutnya').click()
    await expect(stories(page).getByText('6–10 dari 128')).toBeVisible()
    await archive(page).click()
    await expect(stories(page).getByText('1–5 dari 8')).toBeVisible()
    expect(api.calls.at(-1)?.path).toBe('/api/v1/stories?page=1&pageSize=5&state=archived')
  })
})

test.describe('states', () => {
  test('asks for the site and the stories once each', async ({ page }) => {
    const api = await serve(page)
    await open(page)
    await page.waitForLoadState('networkidle')
    expect(api.calls.map(({ path }) => path).sort()).toEqual([
      '/api/v1/site',
      '/api/v1/stories?page=1&pageSize=5',
    ])
  })

  test('a failed load can be tried again', async ({ page }) => {
    const api = await serve(page)
    api.fail = 'GET /api/v1/site'
    await page.goto('/situs')
    await expect(page.getByRole('heading', { name: 'Data nggak bisa dimuat' })).toBeVisible()
    api.fail = ''
    await page.getByRole('button', { name: 'Coba lagi' }).click()
    await expect(page.getByRole('heading', { name: '318' })).toBeVisible()
  })

  test('offline keeps the numbers with their time', async ({ page, context }) => {
    await serve(page)
    await open(page)
    await context.setOffline(true)
    await expect(page.getByText(/^Offline, data \d\d[.:]\d\d$/)).toBeVisible()
    await expect(page.getByRole('heading', { name: '318' })).toBeVisible()
  })

  test('the first day has no visitors, stories or version', async ({ page }) => {
    await serve(page, 'pertama')
    await open(page)
    await expect(page.getByText('Belum ada yang mampir')).toBeVisible()
    await expect(page.getByText('Belum ada cerita.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Terbitkan', exact: true })).toBeVisible()
  })

  for (const search of ['', '?edit=catatsaldo', '?story=sty_1']) {
    test(`axe finds nothing on /situs${search}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await serve(page)
      await open(page)
      if (search) {
        await page.goto(`/situs${search}`)
        await expect(page.getByRole('dialog')).toBeVisible()
      }
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations).toEqual([])
    })
  }
})
