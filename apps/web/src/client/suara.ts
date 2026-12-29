/** The sound itself; loaded after the visitor turned it on. `scripts/suara.ts` draws the samples. */
import { type Bunyi, pakai } from './bunyi'
import koin from './suara/koin.wav?no-inline'
import lempar from './suara/lempar.wav?no-inline'
import mendarat from './suara/mendarat.wav?no-inline'
import rana from './suara/rana.wav?no-inline'
import sakelar from './suara/sakelar.wav?no-inline'
import takik from './suara/takik.wav?no-inline'

const FILES: Record<Bunyi, string> = { mendarat, lempar, koin, rana, takik, sakelar }

const VOICES = 4
/** Seconds before the same sample may play again: a pile of small hits is one sound. */
const AGAIN = 0.06
/** Below this speed, in pixels a second, a touch makes no sound. */
const SOFT = 180
const HARD = 2400

export async function mulai(context: AudioContext) {
  const samples = new Map(
    await Promise.all(
      Object.entries(FILES).map(async ([name, url]) => {
        const response = await fetch(url)
        if (!response.ok) throw new Error(`${name}: ${response.status}`)
        return [name, await context.decodeAudioData(await response.arrayBuffer())] as const
      }),
    ),
  )
  const last = new Map<Bunyi, number>()
  let voices = 0

  pakai((name, speed) => {
    const now = context.currentTime
    if (context.state !== 'running' || document.hidden || speed < SOFT || voices >= VOICES) return
    if (now - (last.get(name) ?? -1) < AGAIN) return
    last.set(name, now)
    const source = context.createBufferSource()
    const volume = context.createGain()
    source.buffer = samples.get(name) ?? null
    // Never twice exactly the same, like a real thing that is touched.
    source.playbackRate.value = 0.96 + Math.random() * 0.08
    volume.gain.value = 0.12 + 0.38 * Math.min((speed - SOFT) / (HARD - SOFT), 1)
    source.connect(volume).connect(context.destination)
    voices++
    source.onended = () => voices--
    source.start()
  })
}
