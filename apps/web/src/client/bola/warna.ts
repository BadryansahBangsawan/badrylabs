/** The colour of the ball. A new one pours over it from the side where it touches something. */

let now = ''
let pouring: Animation | undefined

/** The colour it has, or is about to have; empty for its own ember. */
export const warnaBola = () => now

/** `share` of the ball, counted from the point `dari`, has another colour than the rest of it. */
export interface Celup {
  dasar: string
  warna: string
  share: number
  dari: string
}

/** Colours the ball by where it is, so it works both ways: pulled back, it loses the colour again. */
export function celup(ball: HTMLElement, { dasar, warna, share, dari }: Celup) {
  const goal = share >= 1 ? warna : dasar
  const part = share > 0 && share < 1 ? share.toFixed(3) : '0'
  const { style } = ball
  if (goal === now && part === '0' && style.getPropertyValue('--isi') === '0') return
  pouring?.cancel()
  now = goal
  style.setProperty('--bola-warna', goal)
  style.setProperty('--tuang', warna || 'var(--color-ember)')
  style.setProperty('--dari', dari)
  style.setProperty('--isi', part)
}

export function tuang(ball: HTMLElement, warna: string, dari = '50% 100%') {
  if (warna === now) return
  now = warna
  pouring?.cancel()
  const { style } = ball
  const body = ball.querySelector('.bola-badan') as HTMLElement
  style.setProperty('--tuang', warna || 'var(--color-ember)')
  style.setProperty('--dari', dari)
  style.setProperty('--isi', '0')
  const wave = body.animate(
    { transform: ['scale(0)', 'scale(1)'] },
    { duration: 170, easing: 'ease-out', pseudoElement: '::before' },
  )
  pouring = wave
  wave.onfinish = () => style.setProperty('--bola-warna', warna)
}
