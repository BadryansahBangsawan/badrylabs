/**
 * Draws the six samples of the site into src/client/suara: `bun scripts/suara.ts`. They are made of
 * nothing but sines and noise, so they belong to nobody else. The same run gives the same files.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const RATE = 22050
const TAU = Math.PI * 2

/** Noise that is the same in every run. */
function noise(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 31 - 1
  }
}

/** Lets a band around a frequency through; the frequency may change with every sample. */
function band(q: number) {
  let [low, middle] = [0, 0]
  return (input: number, frequency: number) => {
    const f = 2 * Math.sin((Math.PI * frequency) / RATE)
    low += f * middle
    middle += f * (input - low - q * middle)
    return middle * q
  }
}

/** Rings out from the moment `at`, with `fall` seconds to a third of its strength. */
const ring = (t: number, at: number, fall: number) =>
  t < at ? 0 : Math.min((t - at) / 0.0008, 1) * Math.exp(-(t - at) / fall)

const sine = (t: number, frequency: number) => Math.sin(TAU * frequency * t)

type Draw = () => (t: number) => number

/** Seconds, loudest point, and the drawing itself. */
const samples: Record<string, [number, number, Draw]> = {
  // A rubber ball on wood: a thump that sinks, and the short touch before it. Not lower than this:
  // the speaker of a phone hardly plays anything below 200 Hz.
  mendarat: [
    0.17,
    0.8,
    () => {
      const [hiss, through] = [noise(7), band(0.9)]
      return (t) =>
        Math.sin(TAU * (205 * t + 4.2 * (1 - Math.exp(-t / 0.028)))) * ring(t, 0, 0.042) +
        through(hiss(), 900) * ring(t, 0, 0.006)
    },
  ],
  // Air: a soft sweep up and down without a tone.
  lempar: [
    0.25,
    0.34,
    () => {
      const [hiss, through] = [noise(21), band(0.7)]
      return (t) => {
        const part = t / 0.25
        return (
          through(hiss(), 420 + 1100 * Math.sin(Math.PI * part)) * Math.sin(Math.PI * part) ** 2
        )
      }
    },
  ],
  // Two coins: bright partials that belong to no chord.
  koin: [
    0.3,
    0.42,
    () => (t) =>
      [0, 0.052].reduce((sum, at, i) => {
        const tone = (frequency: number, fall: number) =>
          sine(t - at, frequency * (1 + i * 0.09)) * ring(t, at, fall)
        return (
          sum + (tone(2350, 0.06) + 0.6 * tone(3710, 0.04) + 0.35 * tone(5480, 0.022)) / (1 + i)
        )
      }, 0),
  ],
  // A shutter: it opens, it closes, with a little body.
  rana: [
    0.12,
    0.5,
    () => {
      const [hiss, through] = [noise(3), band(0.5)]
      return (t) =>
        through(hiss(), 2600) * (ring(t, 0, 0.007) + 0.8 * ring(t, 0.058, 0.011)) +
        0.25 * sine(t, 260) * ring(t, 0.058, 0.014)
    },
  ],
  // One notch of a cord over a small wheel.
  takik: [
    0.03,
    0.3,
    () => {
      const [hiss, through] = [noise(11), band(0.5)]
      return (t) => sine(t, 1450) * ring(t, 0, 0.0045) + through(hiss(), 3200) * ring(t, 0, 0.002)
    },
  ],
  // A heavy switch: the click, then the knob in its place.
  sakelar: [
    0.09,
    0.55,
    () => {
      const [hiss, through] = [noise(5), band(0.6)]
      return (t) =>
        through(hiss(), 1700) * ring(t, 0, 0.004) + 0.7 * sine(t, 310) * ring(t, 0.013, 0.017)
    },
  ],
}

/** One channel of 16 bits. */
function wav(values: number[]): Buffer {
  const file = Buffer.alloc(44 + values.length * 2)
  file.write('RIFF', 0)
  file.writeUInt32LE(file.length - 8, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(RATE, 24)
  file.writeUInt32LE(RATE * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(values.length * 2, 40)
  values.forEach((value, i) => {
    file.writeInt16LE(Math.round(value * 32767), 44 + i * 2)
  })
  return file
}

const folder = join(import.meta.dirname, '../src/client/suara')
await mkdir(folder, { recursive: true })
let bytes = 0
for (const [name, [seconds, peak, draw]] of Object.entries(samples)) {
  const at = draw()
  const raw = Array.from({ length: Math.round(seconds * RATE) }, (_, i) => at(i / RATE))
  const most = Math.max(...raw.map(Math.abs))
  // The last 8 ms fade out, so that no sample ends with a click of its own.
  const values = raw.map(
    (value, i) => (value / most) * peak * Math.min((raw.length - 1 - i) / (0.008 * RATE), 1),
  )
  const file = wav(values)
  bytes += file.length
  await writeFile(join(folder, `${name}.wav`), file)
}
console.log(`6 samples, ${(bytes / 1024).toFixed(1)} KB, written to src/client/suara`)
