import { describe, expect, it } from 'vitest'
import { type Chunk, measure, overBudget, withReact } from './size-budget'

const chunk = (file: string, rest: Partial<Chunk> = {}): Chunk => ({
  file,
  isEntry: false,
  imports: [],
  lazy: [],
  modules: [],
  ...rest,
})

const graph = [
  chunk('main.js', { isEntry: true, imports: ['shared.js'], lazy: ['motion.js', 'form.js'] }),
  chunk('shared.js'),
  chunk('form.js'),
  chunk('motion.js', { imports: ['gsap.js', 'shared.js'], lazy: ['jar.js'] }),
  chunk('gsap.js', { modules: ['/r/node_modules/gsap/index.js'] }),
  chunk('jar.js', { imports: ['gsap.js'], modules: ['/r/node_modules/planck/dist/planck.mjs'] }),
]

const sizes: Record<string, number> = {
  'main.js': 10,
  'shared.js': 5,
  'form.js': 3,
  'motion.js': 20,
  'gsap.js': 40,
  'jar.js': 50,
  'app.css': 7,
  'geist.woff2': 8,
}

describe('measure', () => {
  it('splits the client files into the budgets of the architecture', () => {
    const files = Object.keys(sizes)
    expect(measure(graph, files, (file) => sizes[file] ?? 0)).toEqual({
      // the entry and what it imports at once, nothing it loads later
      'first load JS': 15,
      // our own motion code counts with the library, what the entry already loaded does not
      motion: 60,
      physics: 50,
      CSS: 7,
      fonts: 8,
    })
  })

  it('refuses a build without an entry chunk instead of reporting zero', () => {
    expect(() => measure([], [], () => 0)).toThrow(/entry/)
  })
})

describe('withReact', () => {
  it('names the files that carry React or the router', () => {
    const modules = ['/r/node_modules/react-dom/client.js']
    expect(withReact([...graph, chunk('hydrate.js', { modules })])).toEqual(['hydrate.js'])
    expect(withReact(graph)).toEqual([])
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
