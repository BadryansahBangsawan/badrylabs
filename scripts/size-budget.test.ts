import { describe, expect, it } from 'vitest'
import { type Chunk, measure, overBudget } from './size-budget'

const chunk = (file: string, rest: Partial<Chunk> = {}): Chunk => ({
  file,
  isEntry: false,
  route: false,
  imports: [],
  modules: [],
  ...rest,
})

const graph = [
  chunk('entry.js', { isEntry: true, imports: ['react.js'] }),
  chunk('react.js'),
  chunk('home.js', { route: true, imports: ['shared.js'] }),
  chunk('privacy.js', { route: true }),
  chunk('shared.js'),
  chunk('motion.js', { modules: ['/r/node_modules/gsap/index.js'] }),
  chunk('jar.js', { modules: ['/r/node_modules/planck/dist/planck.mjs'] }),
]

const sizes: Record<string, number> = {
  'entry.js': 10,
  'react.js': 20,
  'home.js': 30,
  'privacy.js': 1,
  'shared.js': 5,
  'motion.js': 40,
  'jar.js': 50,
  'app.css': 7,
  'geist.woff2': 8,
}

describe('measure', () => {
  it('splits the client files into the budgets of the architecture', () => {
    const files = Object.keys(sizes)
    expect(measure(graph, files, (file) => sizes[file] ?? 0)).toEqual({
      // entry, its imports and the heaviest route with its imports
      'first load JS': 65,
      motion: 40,
      physics: 50,
      CSS: 7,
      fonts: 8,
    })
  })

  it('refuses a build without an entry chunk instead of reporting zero', () => {
    expect(() => measure([], [], () => 0)).toThrow(/entry/)
  })
})

describe('overBudget', () => {
  const within = {
    'first load JS': 90 * 1024,
    motion: 75 * 1024,
    physics: 60 * 1024,
    CSS: 20 * 1024,
    fonts: 60 * 1024,
  }

  it('passes at the limits', () => {
    expect(overBudget(within)).toEqual([])
  })

  it('names each budget that is exceeded', () => {
    expect(overBudget({ ...within, motion: 75 * 1024 + 1, fonts: 61 * 1024 })).toEqual([
      'motion',
      'fonts',
    ])
  })
})
