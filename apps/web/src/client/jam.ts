/** The clock of Serui: right from the first moment, and it ticks while it can be seen. */
import { jamSerui } from '../scenes/jam'

const clock = document.querySelector<HTMLElement>('.tutup [data-jam]')
if (clock) run(clock)

function run(clock: HTMLElement) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const [hour, dot, minute] = ['span', 'span', 'span'].map((name) => document.createElement(name))
  if (!hour || !dot || !minute) return
  dot.textContent = '.'
  dot.dataset.detik = ''
  clock.replaceChildren(hour, dot, minute)

  let timer: ReturnType<typeof setTimeout> | undefined
  function tick() {
    const now = new Date()
    const [h, m] = jamSerui(now).split('.')
    if (hour && hour.textContent !== h) hour.textContent = h ?? ''
    if (minute && minute.textContent !== m) minute.textContent = m ?? ''
    if (dot) dot.style.opacity = !calm.matches && now.getSeconds() % 2 ? '0.25' : ''
    timer = setTimeout(tick, 1000 - now.getMilliseconds())
  }
  tick()

  new IntersectionObserver((entries) => {
    clearTimeout(timer)
    if (entries.at(-1)?.isIntersecting) tick()
  }).observe(clock)
}
