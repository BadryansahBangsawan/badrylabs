import type { Page } from '@playwright/test'

type Step = { x: number; y: number }

export interface Hand {
  down(at: Step): Promise<unknown>
  move(at: Step): Promise<unknown>
  up(): Promise<unknown>
}

/** A real finger, through the protocol of the browser. */
export async function finger(page: Page): Promise<Hand> {
  const client = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Step[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  return {
    down: (at: Step) => send('touchStart', [at]),
    move: (at: Step) => send('touchMove', [at]),
    up: () => send('touchEnd', []),
  }
}

export async function mouse(page: Page): Promise<Hand> {
  return {
    down: async ({ x, y }: Step) => {
      await page.mouse.move(x, y)
      await page.mouse.down()
    },
    move: ({ x, y }: Step) => page.mouse.move(x, y),
    up: () => page.mouse.up(),
  }
}
