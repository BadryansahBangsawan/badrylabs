/**
 * The jar of scene 3: every drawn ball as a body, and the ball of the site among them. Loaded when
 * the scene comes near, because Planck is large.
 *
 * Until a visitor touches the jar, each ball is held to its drawn place by a weak spring, so a
 * landing splashes them aside and they come back to the drawing. After a touch they are free and
 * lie where gravity leaves them. Lengths in here are metres: one is the radius of the ball.
 */
import { type Body as Benda, BoxShape, CircleShape, Settings, Vec2, World } from 'planck'
import { putar } from '../bola/putar'
import type { Body, Terbang } from '../bola/scene'

export interface Isi {
  element: HTMLElement
  /** Centre and radius as drawn, in pixels of the stage. */
  x: number
  y: number
  r: number
}

export interface Bejana {
  lebar: number
  tinggi: number
  bola: { x: number; y: number; r: number }
  isi: Isi[]
  /** Top of the jar: a new ball comes in here. */
  mulut: number
  /** More balls than this and the oldest new one goes. */
  terbanyak: number
}

interface Satu extends Isi {
  body: Benda
  angle: number
  /** Where the layout puts the element; the transform is counted from here. */
  dasar: { x: number; y: number }
  /** A new transaction: called once, when it first touches something. */
  jatuh?: ((speed: number) => void) | undefined
}

const G = 55
const STEP = 1 / 60
/** Pull back to the drawing: 8 radians a second, a little springy. */
const PULL = 64
const BRAKE = 8.5
const FASTEST = 60
/** The ball of the site is a kind of its own for the walls of the window. */
const EMBER = 2

/** Seconds after the last touch from which the pile is slowed down, and at which it sleeps. */
const CALM = 1.5
const REST = 5

// A stirred pile creeps on for half a minute at one pixel a second. Nobody sees that: let it sleep.
Settings.linearSleepTolerance = 0.06
Settings.angularSleepTolerance = 0.1

export class Toples {
  private readonly world = new World({ gravity: new Vec2(0, G), allowSleep: true })
  private readonly k: number
  private readonly all: Satu[] = []
  private readonly baru: Satu[] = []
  private readonly ember: Benda
  private readonly stick: Benda
  private goal: { x: number; y: number }
  private stir = 0
  private stirTo = { x: 0, y: 0 }
  bebas = false
  flying = false
  private slow = 0
  private clock = 0
  private late = 0
  /** Seconds since something last disturbed the pile. */
  private quiet = 0
  private hit: Terbang['benturan']
  private shown = false
  readonly bangun: () => void

  constructor(private readonly jar: Bejana) {
    const { bola, lebar, tinggi, isi } = jar
    this.k = bola.r
    this.goal = { x: bola.x, y: bola.y }
    const { world, k } = this
    // Balls at the edge of the screen are cut off by it, so walls and floor stand behind them.
    const left = Math.min(0, ...isi.map(({ x, r }) => x - r))
    const right = Math.max(lebar, ...isi.map(({ x, r }) => x + r))
    const floor = Math.max(tinggi, ...isi.map(({ y, r }) => y + r))
    const wall = (x: number, y: number, w: number, h: number, only = {}) =>
      world
        .createBody({ position: new Vec2(x / k, y / k) })
        .createFixture({ shape: new BoxShape(w / k / 2, h / k / 2), friction: 0.5, ...only })
    const deep = 6 * k
    wall(lebar / 2, floor + deep / 2, right - left + deep * 2, deep)
    wall(left - deep / 2, tinggi / 2 - tinggi, deep, tinggi * 4)
    wall(right + deep / 2, tinggi / 2 - tinggi, deep, tinggi * 4)
    // The ball of the site alone also stays inside the window: nobody could take it out there.
    const glass = { filterCategoryBits: 4, filterMaskBits: EMBER, restitution: 0.5 }
    wall(lebar / 2, tinggi + deep / 2, lebar + deep * 2, deep, glass)
    wall(lebar / 2, -deep / 2, lebar + deep * 2, deep, glass)
    wall(-deep / 2, tinggi / 2, deep, tinggi + deep * 2, glass)
    wall(lebar + deep / 2, tinggi / 2, deep, tinggi + deep * 2, glass)

    this.ember = world.createBody({
      type: 'kinematic',
      position: new Vec2(bola.x / k, bola.y / k),
      active: false,
    })
    this.ember.createFixture({
      shape: new CircleShape(0.97),
      density: 1.4,
      restitution: 0.32,
      friction: 0.4,
      filterCategoryBits: EMBER,
    })
    this.stick = world.createBody({ type: 'kinematic', active: false })
    this.stick.createFixture({ shape: new CircleShape(0.6), friction: 0.1 })

    // The drawing lets some balls overlap a little. As bodies they must not, or they never rest.
    const sizes = isi.map(({ r }) => r)
    const spots = [...isi, bola]
    sizes.push(bola.r)
    for (let i = 0; i < isi.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i] as Isi
        const b = spots[j] as Isi
        const far = Math.hypot(a.x - b.x, a.y - b.y)
        const both = (sizes[i] as number) + (sizes[j] as number)
        if (far >= both) continue
        if (j === isi.length) sizes[i] = Math.max(far - bola.r, k * 0.1)
        else {
          sizes[i] = ((sizes[i] as number) * far) / both
          sizes[j] = ((sizes[j] as number) * far) / both
        }
      }
    }
    isi.forEach((satu, i) => {
      const body = this.body(satu.x, satu.y, sizes[i] as number, 0)
      this.all.push({ ...satu, body, angle: 0, dasar: { x: satu.x, y: satu.y } })
    })
    this.bangun = putar((dt) => this.tick(dt))
  }

  private body(x: number, y: number, r: number, gravityScale: number): Benda {
    const { k } = this
    const body = this.world.createBody({
      type: 'dynamic',
      position: new Vec2(x / k, y / k),
      gravityScale,
      linearDamping: 0.15,
      angularDamping: 0.9,
    })
    body.createFixture({
      shape: new CircleShape(Math.max(r / k, 0.08)),
      density: 1,
      restitution: 0.28,
      friction: 0.45,
    })
    return body
  }

  /** Where the ball of the site is, unless it flies in here. */
  bola(x: number, y: number) {
    if (this.flying) return
    this.goal = { x, y }
    const near = y > this.top() - this.k * 3
    if (near !== this.ember.isActive()) {
      this.ember.setTransform(new Vec2(x / this.k, y / this.k), 0)
      this.ember.setActive(near)
    }
    if (near) this.bangun()
  }

  /** The ball has left the scene. */
  tanpaBola() {
    this.flying = false
    this.ember.setType('kinematic')
    this.ember.setActive(false)
    this.late = 0
    this.bangun()
  }

  private top(): number {
    let top = this.jar.tinggi
    for (const { body, r } of this.all) top = Math.min(top, body.getPosition().y * this.k - r)
    return top
  }

  /** A landing throws up what lies around it. */
  ciprat(speed: number) {
    const force = Math.min(speed / this.k / 26, 1.4) * 15
    const at = this.ember.getPosition()
    for (const { body } of this.all) {
      const to = Vec2.sub(body.getPosition(), at)
      const far = to.length()
      const share = Math.max(1 - far / 6.5, 0) ** 1.6
      if (share === 0) continue
      const away = to.x / (far || 1)
      const push = new Vec2(away * force * share * 0.8, -force * share)
      body.setLinearVelocity(Vec2.add(body.getLinearVelocity(), push))
      body.setAngularVelocity(body.getAngularVelocity() + away * share * 9)
    }
    this.late = 0
    this.bangun()
  }

  /** From here on the balls lie where they fall. */
  lepaskan() {
    if (!this.bebas) {
      this.bebas = true
      for (const { body } of this.all) body.setGravityScale(1)
    }
    for (const { body } of this.all) body.setAwake(true)
    this.bangun()
  }

  /** A pointer goes through the jar. */
  aduk(x: number, y: number) {
    const { k, stick } = this
    const touches = this.all.some(({ body, r }) => {
      const at = body.getPosition()
      return Math.hypot(at.x * k - x, at.y * k - y) < r + k * 0.6
    })
    if (!stick.isActive()) {
      if (!touches) return
      stick.setTransform(new Vec2(x / k, y / k), 0)
      stick.setActive(true)
      this.lepaskan()
    }
    this.stirTo = { x: x / k, y: y / k }
    this.stir = 0.12
    this.quiet = 0
    this.bangun()
  }

  miring(x: number, y: number) {
    const now = this.world.getGravity()
    if (Math.hypot(now.x - x * G, now.y - y * G) < G * 0.04) return
    this.world.setGravity(new Vec2(x * G, y * G))
    this.quiet = 0
    this.lepaskan()
  }

  /** Drops a new ball in; `jatuh` runs when it lands. */
  tambah(element: HTMLElement, x: number, r: number, jatuh: (speed: number) => void) {
    const { lebar, tinggi, terbanyak, mulut } = this.jar
    const spot = { x: Math.min(Math.max(x, r), lebar - r), y: mulut }
    const body = this.body(spot.x, spot.y, r, 1)
    body.setLinearVelocity(new Vec2(0, 14))
    body.setAngularVelocity((Math.random() - 0.5) * 8)
    body.setBullet(true)
    const satu = { element, ...spot, r, body, angle: 0, dasar: { x: lebar / 2, y: tinggi }, jatuh }
    this.all.push(satu)
    this.baru.push(satu)
    this.quiet = 0
    if (this.all.length + 1 > terbanyak) this.buang(this.baru.shift() as Satu)
    this.lepaskan()
    this.draw(0)
  }

  private buang(satu: Satu) {
    this.world.destroyBody(satu.body)
    this.all.splice(this.all.indexOf(satu), 1)
    satu.element.remove()
  }

  /** The thrown ball is one of the bodies until it has come to rest. */
  terbang(bola: Body, dt: number): Terbang {
    const { ember, k } = this
    if (!this.flying) {
      this.flying = true
      this.quiet = 0
      this.slow = 0
      this.clock = 0
      ember.setActive(true)
      ember.setType('dynamic')
      ember.setTransform(new Vec2(bola.x / k, bola.y / k), 0)
      const speed = Math.hypot(bola.vx, bola.vy) / k
      const share = Math.min(1, FASTEST / (speed || 1)) / k
      ember.setLinearVelocity(new Vec2(bola.vx * share, bola.vy * share))
      ember.setBullet(true)
      this.lepaskan()
    }
    this.clock += dt
    const at = ember.getPosition()
    const { x, y } = ember.getLinearVelocity()
    const ahead = this.late
    bola.x = (at.x + x * ahead) * k
    bola.y = (at.y + y * ahead) * k
    bola.vx = x * k
    bola.vy = y * k
    const benturan = this.hit
    this.hit = undefined
    this.slow = this.stir <= 0 && !this.moves() && !ember.isAwake() ? this.slow + dt : 0
    // A pile can tremble for long without going anywhere.
    const selesai = this.slow > 0 || (this.clock > 5 && Math.hypot(x, y) < 0.5)
    if (selesai) this.mendarat()
    this.bangun()
    return { benturan, selesai }
  }

  /** The hand or the path moves the ball again. */
  mendarat() {
    if (!this.flying) return
    this.flying = false
    this.ember.setType('kinematic')
  }

  /** Stops while nobody can see the jar. */
  tampak(shown: boolean) {
    this.shown = shown
    if (shown) this.bangun()
  }

  hapus() {
    this.shown = false
    for (const satu of this.baru) satu.element.remove()
    for (const { element } of this.all) {
      element.style.transform = ''
      element.style.rotate = ''
    }
  }

  private tick(dt: number): boolean {
    if (!this.shown) return false
    this.late += dt
    let steps = 0
    while (this.late >= STEP && steps < 4) {
      this.late -= STEP
      steps++
      this.step()
    }
    if (steps === 4) this.late = 0
    const moving = this.flying || this.stir > 0 || this.moves()
    this.draw(moving ? this.late : 0)
    return moving
  }

  private step() {
    const { world, ember, stick, k, all } = this
    if (!this.flying && ember.isActive()) {
      const at = ember.getPosition()
      const go = new Vec2((this.goal.x / k - at.x) / STEP, (this.goal.y / k - at.y) / STEP)
      const fast = go.length()
      // Too far for one step: the ball was put there, it did not travel there.
      if (fast > FASTEST * 2) {
        ember.setTransform(new Vec2(this.goal.x / k, this.goal.y / k), 0)
        go.setZero()
      }
      // A speed that only corrects a rounding would keep the whole pile awake.
      if (fast < 0.01) go.setZero()
      else this.quiet = 0
      ember.setLinearVelocity(go)
    }
    if (this.stir > 0) {
      this.stir -= STEP
      const at = stick.getPosition()
      const go = new Vec2((this.stirTo.x - at.x) / STEP, (this.stirTo.y - at.y) / STEP)
      const fast = go.length()
      if (fast > 34) go.mul(34 / fast)
      stick.setLinearVelocity(go)
      if (this.stir <= 0) stick.setActive(false)
    }
    if (this.bebas) this.settle()
    else {
      for (const { body, x, y } of all) {
        const at = body.getPosition()
        const v = body.getLinearVelocity()
        const pull = PULL * STEP
        const keep = 1 - BRAKE * STEP
        const vx = v.x * keep + (x / k - at.x) * pull
        const vy = v.y * keep + (y / k - at.y) * pull
        if (Math.abs(vx) + Math.abs(vy) > 0.004) body.setLinearVelocity(new Vec2(vx, vy))
        const turn = body.getAngularVelocity() * keep - body.getAngle() * pull
        if (Math.abs(turn) > 0.004) body.setAngularVelocity(turn)
      }
    }

    const before = Vec2.clone(ember.getLinearVelocity())
    world.step(STEP, 6, 2)
    if (this.flying) this.feel(before)
    for (const satu of this.baru) {
      if (!satu.jatuh) continue
      for (let edge = satu.body.getContactList(); edge; edge = edge.next ?? null) {
        if (!edge.contact.isTouching()) continue
        satu.jatuh(satu.body.getLinearVelocity().length() * k)
        satu.jatuh = undefined
        satu.body.setBullet(false)
        break
      }
    }
  }

  /** Balls that are jammed tremble without end; friction with the air ends it. */
  private settle() {
    const { all, ember, quiet } = this
    this.quiet += STEP
    const thick = quiet > CALM ? 4 : 0
    const bodies = [ember, ...all.map(({ body }) => body)]
    if (ember.getLinearDamping() !== thick) {
      for (const body of bodies) body.setLinearDamping(thick)
      for (const body of bodies) body.setAngularDamping(thick)
    }
    if (quiet > REST) for (const body of bodies) if (body.isAwake()) body.setAwake(false)
  }

  /** What gravity does not explain in the speed of the ball was a hit. */
  private feel(before: Vec2) {
    const { ember, k } = this
    const g = this.world.getGravity()
    const v = ember.getLinearVelocity()
    const dx = v.x - before.x - g.x * STEP
    const dy = v.y - before.y - g.y * STEP
    const jolt = Math.hypot(dx, dy)
    if (jolt * k < (this.hit?.speed ?? 220)) return
    this.hit = { speed: jolt * k, normal: { x: dx / jolt, y: dy / jolt } }
  }

  private moves(): boolean {
    const { k } = this
    for (const { body, x, y } of this.all) {
      if (this.bebas) {
        if (body.isAwake()) return true
        continue
      }
      const v = body.getLinearVelocity()
      const at = body.getPosition()
      if (v.length() > 0.02 || Math.abs(body.getAngularVelocity()) > 0.02) return true
      if (Math.hypot(at.x * k - x, at.y * k - y) > 1.2) return true
    }
    return false
  }

  private draw(ahead: number) {
    const { k } = this
    for (const satu of this.all) {
      const { body, element, dasar } = satu
      const at = body.getPosition()
      const v = body.getLinearVelocity()
      const x = (at.x + v.x * ahead) * k - dasar.x
      const y = (at.y + v.y * ahead) * k - dasar.y
      const turn = body.getAngle() + body.getAngularVelocity() * ahead
      // At its drawn place to the pixel: leave it to the drawing.
      const home = Math.hypot(x, y) < 1.2 && ahead === 0 && !this.bebas
      const text = home
        ? ''
        : `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(calc(var(--r, 0deg) + ${turn.toFixed(3)}rad))`
      if (element.style.transform !== text) {
        element.style.rotate = home ? '' : '0deg'
        element.style.transform = text
      }
    }
  }
}
