/** Scene 4: the ball drops into the ring as the shutter. Press it and the letter becomes a PDF. */
import gsap from 'gsap'
import type { Adegan, Ukuran } from '../bola/scene'
import { pull, SETTLE } from '../bola/spring'
import { bunyi } from '../bunyi'

const cari = <T extends Element>(selector: string) =>
  document.querySelector<T>(`.berkas ${selector}`) as T

/** Longer than a tap: the visitor holds the shutter and the corners start to search. */
const HOLD = 0.22
/** Two pictures cannot follow each other faster, so the flash never flickers. */
const PAUSE = 450

export function berkas(): Adegan {
  const section = document.querySelector('.berkas') as HTMLElement
  const paper = cari<HTMLElement>('[data-kertas]')
  const shade = cari('[data-bayang]')
  const frame = cari('[data-tepi]')
  const corners = [...section.querySelectorAll('[data-sudut]')]
  const ring = cari<HTMLButtonElement>('[data-rana]')
  const pdf = cari<HTMLElement>('[data-pdf]')
  const flash = cari('[data-kilat]')
  const news = cari('[data-kabar]')

  // The ball is the shutter now: the ring still takes a click, but it is no second control.
  ring.tabIndex = -1
  ring.setAttribute('aria-hidden', 'true')
  section.classList.add('memotret')
  gsap.set(paper, { transformPerspective: 1100 * (window.innerWidth / 1440 + 0.4) })

  let laptop = true
  /** From the paper to where the PDF rests, in pixels. */
  let out = { x: 0, y: 0, h: 0 }
  let show: gsap.core.Timeline | gsap.core.Tween | undefined
  let waiting: gsap.core.Tween | undefined
  let taken = 0
  let near = true
  /** The visitor had the ball: the next landing takes a picture on a phone too. */
  let played = false

  const crooked = () =>
    laptop
      ? { rotation: -7, rotationX: 17, rotationY: -15, scale: 0.9, y: 0 }
      : { rotation: -7, rotationX: 0, rotationY: 0, scale: 1, y: 0 }
  const straight = () => ({
    rotation: 0,
    rotationX: 0,
    rotationY: 0,
    y: 0,
    // On a phone it makes room under itself for the PDF.
    scale: laptop ? 1 : 0.68,
    transformOrigin: laptop ? '50% 50%' : '50% 0%',
  })
  const lost = () => ({ x: 14, y: -18, rotation: 4, scaleX: 1.07, scaleY: 0.95, skewX: 3 })
  const found = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0 }

  function stop() {
    waiting?.kill()
    waiting = undefined
    show?.kill()
    gsap.killTweensOf([paper, shade, frame, pdf, flash, ...corners])
    gsap.set(flash, { opacity: 0 })
  }

  /** Before the picture: the letter lies there as somebody put it down. */
  function lay(looking: boolean) {
    gsap.set(paper, { transformOrigin: laptop ? '50% 50%' : '50% 0%', ...crooked() })
    gsap.set(frame, { ...(looking ? lost() : found), opacity: 1 })
    gsap.set(corners, { scale: 1 })
    gsap.set(shade, { opacity: laptop ? 1 : 0 })
    gsap.set(pdf, { autoAlpha: 0 })
    news.textContent = ''
  }

  /** The approved picture: on a laptop the finished PDF, on a phone the letter in its corners. */
  function rest() {
    stop()
    if (!laptop) {
      lay(false)
      return
    }
    gsap.set(paper, straight())
    gsap.set([frame, shade], { opacity: 0 })
    gsap.set(pdf, { autoAlpha: 1, x: 0, y: 0, scale: 1, clipPath: 'none' })
  }

  /** The corners look around for the edges of the paper until they are told to stop. */
  function search() {
    stop()
    gsap.to(pdf, { autoAlpha: 0, duration: 0.12 })
    gsap.to(paper, { ...crooked(), duration: 0.35, ease: 'power2.out' })
    gsap.to(shade, { opacity: laptop ? 1 : 0, duration: 0.35 })
    gsap.to(frame, { opacity: 1, duration: 0.12 })
    const random = gsap.utils.random
    const wander = () => {
      show = gsap.to(frame, {
        x: random(-34, 34),
        y: random(-40, 40),
        rotation: random(-9, 9),
        scaleX: random(0.8, 1.14),
        scaleY: random(0.8, 1.12),
        skewX: random(-9, 9),
        duration: random(0.22, 0.38),
        ease: 'power2.inOut',
        onComplete: wander,
      })
    }
    wander()
    gsap.to(corners, {
      scale: 1.35,
      duration: 0.24,
      ease: 'sine.inOut',
      stagger: { each: 0.07, repeat: -1, yoyo: true },
    })
  }

  /** The corners jump onto the edges. */
  const snap = (timeline: gsap.core.Timeline, at: number) =>
    timeline
      .to(frame, { ...found, opacity: 1, duration: 0.26, ease: 'back.out(2.2)' }, at)
      .fromTo(
        corners,
        { scale: 1.9 },
        { scale: 1, duration: 0.36, ease: 'back.out(3)', stagger: 0.03 },
        at,
      )

  /** Every press comes through here: the shutter closes now. */
  function take() {
    if (performance.now() - taken < PAUSE) return
    taken = performance.now()
    const looking = Boolean(show?.isActive())
    const at = looking
      ? { x: gsap.getProperty(frame, 'x'), rotation: gsap.getProperty(frame, 'rotation') }
      : undefined
    stop()
    // Behind the flash the letter lies as before the picture.
    lay(true)
    if (at) gsap.set(frame, at)
    bunyi('rana')
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12)

    const { x, y, h } = out
    const timeline = gsap.timeline({
      onComplete: () => {
        news.textContent = pdf.textContent
      },
    })
    show = timeline
    timeline
      .fromTo(flash, { opacity: 1 }, { opacity: 0, duration: 0.08, ease: 'none' }, 0.02)
      .fromTo(ring, { scale: 0.93 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' }, 0)
    snap(timeline, 0.06)
    timeline
      .to(paper, { ...straight(), duration: 0.62, ease: 'power3.inOut' }, 0.36)
      .to(shade, { opacity: 0, duration: 0.4, ease: 'power1.out' }, 0.44)
      .to(frame, { opacity: 0, duration: 0.16 }, 0.9)
      // Out of the lower edge: what is still behind the paper is cut off.
      .set(
        pdf,
        { autoAlpha: 1, x, y: y - h, scale: 1, clipPath: `inset(${h}px 0px 0px 0px)` },
        0.92,
      )
      .to(
        pdf,
        {
          y: y - (laptop ? h * 0.38 : 0),
          clipPath: `inset(${laptop ? h * 0.38 : 0}px 0px 0px 0px)`,
          duration: 0.34,
          ease: laptop ? 'power2.out' : 'back.out(1.5)',
        },
        0.92,
      )
    if (!laptop) return
    timeline
      .to(pdf, { clipPath: 'inset(0px 0px 0px 0px)', duration: 0.1 }, 1.3)
      .to(pdf, { x: 0, duration: 0.62, ease: 'power2.inOut' }, 1.28)
      .to(pdf, { y: 0, duration: 0.62, ease: 'back.inOut(1.5)' }, 1.28)
      .set(pdf, { clipPath: 'none' })
  }

  ring.addEventListener('click', take)
  lay(true)

  function letGo() {
    waiting?.kill()
    played = true
    // Still over the ring: it snaps back into it, and the picture is taken.
    adegan.terbang = near ? home : undefined
    if (near) take()
  }

  const adegan: Adegan = {
    id: 'berkas',
    cincin: '#0a0a0b',
    kendali: { peran: 'button', nama: ring.getAttribute('aria-label') ?? '' },

    stasiun(ukuran) {
      const { istirahat, tahan } = ukuran
      const { r } = istirahat
      laptop = getComputedStyle(pdf).left !== '0px'
      // Measured without what the movement did to them.
      const height = paper.offsetTop + paper.offsetHeight * (laptop ? 1 : 0.68)
      out = {
        x: paper.offsetLeft + paper.offsetWidth / 2 - pdf.offsetLeft - pdf.offsetWidth / 2,
        y: height - pdf.offsetTop,
        h: pdf.offsetHeight,
      }
      if (!laptop) out.y += r * 0.12
      return [
        { ...istirahat, y: istirahat.y - r * 2.4, pada: 0, lewat: 'ikut' },
        {
          ...istirahat,
          pada: tahan * 0.45,
          lewat: 'jatuh',
          benturan: { x: 0, y: -1 },
          istirahat: true,
        },
        { ...istirahat, pada: tahan },
      ]
    },

    sentuh() {
      take()
      return undefined
    },
    pegang() {
      waiting?.kill()
      waiting = gsap.delayedCall(HOLD, search)
    },
    lepas() {
      letGo()
      return false
    },
    batal: letGo,
    tiap({ x, y, r }, { istirahat }: Ukuran) {
      near = Math.hypot(x - istirahat.x, y - istirahat.y) < r * 0.8
    },

    mendarat(speed) {
      if (speed === 0) rest()
      else if (laptop || played) take()
      else {
        stop()
        lay(true)
        show = snap(gsap.timeline(), 0)
      }
      if (speed > 0)
        gsap.fromTo(ring, { scale: 0.93 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' })
      played = false
    },
    pergi() {
      stop()
      lay(true)
    },
  }

  const home: NonNullable<Adegan['terbang']> = (bola, dt, { istirahat }) => {
    const x = { value: bola.x, speed: bola.vx }
    const y = { value: bola.y, speed: bola.vy }
    pull(x, istirahat.x, SETTLE, dt)
    pull(y, istirahat.y, SETTLE, dt)
    Object.assign(bola, { x: x.value, vx: x.speed, y: y.value, vy: y.speed })
    return { selesai: Math.hypot(x.value - istirahat.x, y.value - istirahat.y) < 1 }
  }
  return adegan
}
