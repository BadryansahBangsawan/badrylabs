import { expect, type Page } from '@playwright/test'

export const PHONE = { width: 390, height: 844 }
export const LAPTOP = { width: 1440, height: 900 }

export interface Spot {
  x: number
  y: number
  r: number
}

const spotOf = (page: Page, selector: string): Promise<Spot> =>
  page.evaluate((query) => {
    const box = (document.querySelector(query) as Element).getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, r: box.width / 2 }
  }, selector)

export const ball = (page: Page) => spotOf(page, '#bola')

/** How far the ball is from the resting place of a scene. */
export async function away(page: Page, scene: string): Promise<number> {
  const [is, rest] = await Promise.all([
    ball(page),
    spotOf(page, `[data-adegan="${scene}"] [data-stasiun]`),
  ])
  return Math.hypot(is.x - rest.x, is.y - rest.y)
}

export const comesToRest = (page: Page, scene: string) =>
  expect.poll(() => away(page, scene), { timeout: 6000 }).toBeLessThan(1.5)

/** Opens the page with the opening already seen, unless a test wants to see it. */
export async function open(page: Page, { opening = false, path = '/' } = {}) {
  if (!opening) await page.addInitScript(() => sessionStorage.setItem('buka', '1'))
  await page.goto(path)
  await page.waitForFunction(() => document.documentElement.classList.contains('hidup'))
}

/** Scrolls as a wheel does, so that the ball rolls instead of jumping; stops where the page ends. */
export async function scrollTo(page: Page, screens: number) {
  await page.evaluate(async (goal) => {
    const last = document.documentElement.scrollHeight - innerHeight
    const end = Math.min(goal * innerHeight, last)
    while (Math.abs(end - scrollY) > 1) {
      window.scrollTo(0, scrollY + Math.sign(end - scrollY) * Math.min(90, Math.abs(end - scrollY)))
      await new Promise(requestAnimationFrame)
    }
  }, screens)
}

/** The CatatKerja card as it is shown: the face that is not hidden from a screen reader. */
export const card = (page: Page) => page.locator('.kartu-muka[aria-hidden="false"]')

/** Screens of scrolling at which the ball lies in the corner of the check. */
export const AT_CHECK = 2.1
