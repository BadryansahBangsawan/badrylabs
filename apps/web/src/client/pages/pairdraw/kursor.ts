import { putar } from '../../bola/putar'
import type { Point } from '../../bola/scene'
import { isStill, type Moving, pull, type Spring } from '../../bola/spring'

/** A cursor on two springs, moved away from the place the drawing gives it. */
export class Kursor {
  readonly element: HTMLElement
  private readonly x: Moving = { value: 0, speed: 0 }
  private readonly y: Moving = { value: 0, speed: 0 }
  private goal: Point = { x: 0, y: 0 }
  private home: Point = { x: 0, y: 0 }
  private akhir = 0

  constructor(
    section: HTMLElement,
    nama: string,
    private readonly spring: Spring,
    /** It goes where the pointer goes; the others keep their name in the window. */
    private readonly bebas = false,
  ) {
    this.element = section.querySelector(`[data-kursor="${nama}"]`) as HTMLElement
  }

  /** Measures where it stands at rest, in pixels of its parent. */
  ukur() {
    const { element } = this
    this.home = { x: element.offsetLeft, y: element.offsetTop }
    const name = element.lastElementChild as HTMLElement
    const left = element.offsetParent?.getBoundingClientRect().x ?? 0
    this.akhir =
      document.documentElement.clientWidth - left - name.offsetLeft - name.offsetWidth - 6
  }

  /** Points at a place in its parent. */
  ke(at: Point) {
    const x = this.bebas ? at.x : Math.min(at.x, this.akhir)
    this.goal = { x: x - this.home.x, y: at.y - this.home.y }
    this.run()
  }

  pulang() {
    this.goal = { x: 0, y: 0 }
    this.run()
  }

  private readonly run = putar((dt) => {
    const { x, y, goal } = this
    pull(x, goal.x, this.spring, dt)
    pull(y, goal.y, this.spring, dt)
    const moving = !isStill(x, goal.x, 0.3) || !isStill(y, goal.y, 0.3)
    if (!moving) {
      Object.assign(x, { value: goal.x, speed: 0 })
      Object.assign(y, { value: goal.y, speed: 0 })
    }
    this.element.style.transform = `translate3d(${x.value.toFixed(1)}px,${y.value.toFixed(1)}px,0)`
    return moving
  })
}

/** Runs steps at their own times; a new run stops the one before it. */
export class Naskah {
  private timers: ReturnType<typeof setTimeout>[] = []

  main(steps: [ms: number, run: () => void][]) {
    this.henti()
    this.timers = steps.map(([ms, run]) => setTimeout(run, ms))
  }

  henti() {
    for (const timer of this.timers) clearTimeout(timer)
    this.timers = []
  }
}
