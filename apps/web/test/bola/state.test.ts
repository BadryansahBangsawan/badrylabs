import { describe, expect, it } from 'vitest'
import { type Event, next, type State } from '../../src/client/bola/state'

const run = (from: State, ...events: Event[]) => events.reduce<State>(next, from)

describe('who moves the ball', () => {
  it('can be grabbed at any moment', () => {
    const states: State[] = ['membuka', 'mengikuti', 'dilempar', 'pulang', 'melompat', 'terpasang']
    for (const state of states) expect(next(state, 'pegang')).toBe('dipegang')
  })

  it('always finds its way back into the story after a throw', () => {
    expect(run('mengikuti', 'pegang', 'lepas')).toBe('dilempar')
    expect(run('dilempar', 'lelah', 'sampai')).toBe('mengikuti')
  })

  it('comes home at once when the visitor scrolls on', () => {
    expect(next('dilempar', 'gulir')).toBe('pulang')
    expect(next('terpasang', 'gulir')).toBe('pulang')
  })

  it('stays in the hand while the page moves', () => {
    expect(run('dipegang', 'gulir', 'loncat', 'lelah', 'sampai')).toBe('dipegang')
  })

  it('lets a scroll or a tap end the opening', () => {
    expect(next('membuka', 'gulir')).toBe('pulang')
    expect(next('membuka', 'lepas')).toBe('pulang')
  })

  it('crosses a long jump in one arc, also from an object', () => {
    for (const state of ['mengikuti', 'pulang', 'terpasang'] as const) {
      expect(run(state, 'loncat', 'sampai')).toBe('mengikuti')
    }
  })

  it('goes back without a throw, and leaps to a station that moved', () => {
    for (const state of ['dipegang', 'dilempar', 'terpasang', 'melompat'] as const) {
      expect(run(state, 'kembali', 'sampai')).toBe('mengikuti')
      expect(run(state, 'berangkat', 'sampai')).toBe('mengikuti')
    }
  })

  it('rolls down by itself when the keyboard lets go', () => {
    expect(run('mengikuti', 'pasang', 'lepas')).toBe('dilempar')
  })

  it('goes home without a throw when a hand only opens', () => {
    expect(run('mengikuti', 'pegang', 'kembali')).toBe('pulang')
    expect(next('mengikuti', 'kembali')).toBe('pulang')
  })

  it('ignores what means nothing now', () => {
    expect(next('mengikuti', 'gulir')).toBe('mengikuti')
    expect(next('mengikuti', 'lelah')).toBe('mengikuti')
  })
})
