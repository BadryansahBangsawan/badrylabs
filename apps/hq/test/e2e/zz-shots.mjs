import { chromium } from '@playwright/test'

const out = process.argv[2]
const only = process.argv[3]
const V = [
  ['catatkerja', '/?app=catatkerja'],
  ['catatsaldo', '/?app=catatsaldo'],
  ['pairdraw', '/?app=pairdraw'],
  ['usaha-ringkas', '/pengguna?app=catatkerja&lihat=usaha&buka=catatkerja.org_1'],
  ['usaha-riwayat', '/pengguna?app=catatkerja&lihat=usaha&buka=catatkerja.org_1&tab=riwayat'],
]
const b = await chromium.launch()
for (const [scheme, t] of [
  ['light', 'terang'],
  ['dark', 'gelap'],
])
  for (const [w, d] of [
    [1440, 'laptop'],
    [390, 'hp'],
  ]) {
    const c = await b.newContext({
      viewport: { width: w, height: w === 390 ? 844 : 1300 },
      colorScheme: scheme,
      reducedMotion: 'reduce',
      locale: 'id-ID',
      timezoneId: 'Asia/Jakarta',
      baseURL: 'http://localhost:5440',
    })
    const p = await c.newPage()
    p.on('pageerror', (e) => console.log(e.message))
    p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)))
    for (const [n, path] of V) {
      if (only && !`${n}-${d}-${t}`.includes(only)) continue
      await p.goto(path)
      await p.waitForTimeout(1500)
      if (!n.startsWith('usaha')) {
        const h = await p.evaluate(() => document.documentElement.scrollHeight)
        await p.setViewportSize({ width: w, height: h })
        await p.waitForTimeout(200)
      }
      if (n.startsWith('usaha') && w === 390) {
        const h = await p.evaluate(() => document.querySelector('dialog')?.scrollHeight ?? 844)
        await p.setViewportSize({ width: w, height: Math.min(h, 2400) })
        await p.waitForTimeout(200)
      }
      await p.screenshot({ path: `${out}/${n}-${d}-${t}.png`, fullPage: !n.startsWith('usaha') })
      await p.setViewportSize({ width: w, height: w === 390 ? 844 : 1300 })
    }
    await c.close()
  }
await b.close()
