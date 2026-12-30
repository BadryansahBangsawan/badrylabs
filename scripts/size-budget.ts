/** Fails when the built site exceeds a budget of docs/architecture.md. Run after a build. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

export interface Chunk {
  file: string
  isEntry: boolean
  imports: string[]
  /** Files it loads later, with `import()`. */
  lazy: string[]
  modules: string[]
}

const LIMITS_KB = { 'first load JS': 90, motion: 75, physics: 60, CSS: 20, fonts: 60 } as const

export type Sizes = Record<keyof typeof LIMITS_KB, number>

/**
 * Sums the client files per budget; `size` is the compressed size of one file. The page loads one
 * entry with its static imports; the motion code is what that entry imports later around GSAP.
 */
export function measure(graph: Chunk[], files: string[], size: (file: string) => number): Sizes {
  const byFile = new Map(graph.map((chunk) => [chunk.file, chunk]))
  const total = (list: Iterable<string>) => [...list].reduce((sum, file) => sum + size(file), 0)

  function closure(file: string, seen = new Set<string>()): Set<string> {
    if (seen.has(file)) return seen
    seen.add(file)
    for (const next of byFile.get(file)?.imports ?? []) closure(next, seen)
    return seen
  }

  const uses = (file: string, library: string) =>
    byFile.get(file)?.modules.some((id) => id.includes(`/node_modules/${library}/`)) ?? false

  const entry = new Set<string>()
  for (const chunk of graph) if (chunk.isEntry) closure(chunk.file, entry)
  if (entry.size === 0) throw new Error('No entry chunk in the bundle graph: build the site first.')

  const physics = graph.filter((chunk) => uses(chunk.file, 'planck')).map((chunk) => chunk.file)
  const motion = new Set<string>()
  for (const file of new Set(graph.flatMap((chunk) => chunk.lazy))) {
    const later = [...closure(file)]
    if (!later.some((name) => uses(name, 'gsap'))) continue
    for (const name of later) if (!entry.has(name) && !physics.includes(name)) motion.add(name)
  }

  return {
    'first load JS': total(entry),
    motion: total(motion),
    physics: total(physics),
    CSS: total(files.filter((file) => file.endsWith('.css'))),
    fonts: total(files.filter((file) => file.endsWith('.woff2'))),
  }
}

/** Client files that carry React or the router: the site must send neither. */
export function withReact(graph: Chunk[]): string[] {
  return graph
    .filter((chunk) =>
      chunk.modules.some((id) => /\/node_modules\/(react|react-dom|@tanstack)\//.test(id)),
    )
    .map((chunk) => chunk.file)
}

export function overBudget(sizes: Sizes): (keyof Sizes)[] {
  return (Object.keys(LIMITS_KB) as (keyof Sizes)[]).filter(
    (name) => sizes[name] > LIMITS_KB[name] * 1024,
  )
}

function main(app: string) {
  const client = join(app, '.cloudflare/output/v1/workers/default/assets')
  const graph: Chunk[] = JSON.parse(
    readFileSync(join(app, '.cloudflare/bundle-graph.json'), 'utf8'),
  )
  const files = readdirSync(client, { recursive: true, encoding: 'utf8' })
  const sizes = measure(graph, files, (file) => gzipSync(readFileSync(join(client, file))).length)
  const failed = overBudget(sizes)
  for (const [name, limit] of Object.entries(LIMITS_KB)) {
    const kb = (sizes[name as keyof Sizes] / 1024).toFixed(1)
    const mark = failed.includes(name as keyof Sizes) ? 'FAIL' : 'ok  '
    console.log(`${mark} ${name.padEnd(14)} ${kb.padStart(6)} KB of ${limit} KB (gzip)`)
  }
  const react = withReact(graph)
  if (react.length > 0) console.log(`FAIL React reaches the browser in ${react.join(', ')}`)
  if (failed.length > 0 || react.length > 0) process.exit(1)
}

if (process.argv[1] === import.meta.filename) main(process.argv[2] ?? 'apps/web')
