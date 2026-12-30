/** Reads the days of the line of changes; the numbers stand on the chart as the server drew it. */
import { titik } from '../scenes/garis-kurva'

const DAY = 86_400_000

export function hariGaris(chart: HTMLElement) {
  const english = document.documentElement.lang === 'en'
  const values = (chart.dataset.nilai ?? '').split(' ').map(Number)
  const first = Date.parse(chart.dataset.mulai ?? '')
  const locale = english ? 'en-GB' : 'id-ID'
  const number = new Intl.NumberFormat(locale)
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' })
  const word = english ? 'changes' : 'perubahan'
  return {
    values,
    number,
    /** Places of the days in a box of 1000 by 100. */
    points: titik(values.map((value) => ({ date: '', value }))),
    read: (day: number) =>
      `${date.format(new Date(first + day * DAY))} · ${number.format(values[day] ?? 0)} ${word}`,
  }
}

const chart = document.querySelector<HTMLElement>('.garis [data-grafik]')
// Without motion the slider of the page itself reads the days; else the ball does, see `garis`.
if (chart && !document.documentElement.classList.contains('gerak')) still(chart)

function still(chart: HTMLElement) {
  const input = chart.querySelector('input')
  const ball = chart.querySelector<HTMLElement>('[data-stasiun]')
  const label = chart.querySelector<HTMLElement>('[data-baca]')
  if (!input || !ball || !label) return
  const { points, read } = hariGaris(chart)
  const last = points.length - 1

  const show = () => {
    const day = Number(input.value)
    const [point, today] = [points[day], points[last]]
    if (!point || !today) return
    const { width, height } = chart.getBoundingClientRect()
    const x = (point.x / 1000) * width
    const y = (point.y / 100) * height
    ball.style.transform = `translate(${x - width}px,${y - (today.y / 100) * height}px)`
    input.setAttribute('aria-valuetext', read(day))
    label.textContent = read(day)
    label.style.visibility = day === last ? 'hidden' : 'visible'
    const half = label.offsetWidth / 2
    const inside = Math.min(Math.max(x, half + 8), innerWidth - half - 8)
    const above = y - ball.offsetHeight * 0.68
    label.style.transform = `translate(${inside}px,${above}px) translate(-50%,-100%)`
  }
  input.addEventListener('input', show)
  input.addEventListener('blur', () => {
    input.value = String(last)
    show()
  })
}
