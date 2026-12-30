/** The big curve at the foot of the page, in the units of the drawing. No movement in here. */
export interface Titik {
  x: number
  y: number
}

export interface Bidang {
  lebar: number
  tinggi: number
  tebal: number
  /** Centre of the ball at rest. */
  bola: Titik
  /** The curve leaves the page at `a`, its handles are `p` and `q`, and it ends at `b`. */
  a: Titik
  p: Titik
  q: Titik
  b: Titik
}

/** From design/situs.fig, "Kurva" on the laptop and on the phone. */
export const BIDANG: Record<'laptop' | 'hp', Bidang> = {
  laptop: {
    lebar: 500,
    tinggi: 540,
    tebal: 84,
    bola: { x: 410, y: 120 },
    a: { x: 0, y: 540 },
    p: { x: 0, y: 260 },
    q: { x: 160, y: 120 },
    b: { x: 420, y: 120 },
  },
  hp: {
    lebar: 390,
    tinggi: 190,
    tebal: 40,
    bola: { x: 266, y: 76 },
    a: { x: 60, y: 220 },
    p: { x: 60, y: 120 },
    q: { x: 130, y: 80 },
    b: { x: 240, y: 80 },
  },
}

/** The curve to a ball somewhere else: a ball that comes close gets shorter handles. */
export function lengkung(bidang: Bidang, bola: Titik) {
  const { a, p, q, b } = bidang
  const end = { x: b.x + bola.x - bidang.bola.x, y: b.y + bola.y - bidang.bola.y }
  const far = Math.hypot(end.x - a.x, end.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y)
  const part = Math.min(Math.max(far, 0.35), 1.5)
  return {
    a,
    p: { x: a.x + (p.x - a.x) * part, y: a.y + (p.y - a.y) * part },
    q: { x: end.x + (q.x - b.x) * part, y: end.y + (q.y - b.y) * part },
    b: end,
  }
}

const n = (value: number) => Number(value.toFixed(1))

export const jalur = ({ a, p, q, b }: ReturnType<typeof lengkung>) =>
  `M${n(a.x)} ${n(a.y)}C${n(p.x)} ${n(p.y)} ${n(q.x)} ${n(q.y)} ${n(b.x)} ${n(b.y)}`
