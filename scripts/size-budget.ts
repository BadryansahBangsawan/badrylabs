/** Fails when the built site exceeds a budget of docs/architecture.md. Run after a build. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

export interface Chunk {
  file: string
  isEntry: boolean
  route: boolean
  imports: string[]
  modules: string[]
}

const LIMITS_KB = { 'first load JS': 90, motion: 75, physics: 60, CSS: 20, fonts: 60 } as const

export type Sizes = Record<keyof typeof LIMITS_KB, number>

/** Sums the client files per budget; `size` is the compressed size of one file. */
export function measure(graph: Chunk[], files: string[], size: (file: string) => number): Sizes {
  const byFile = new Map(graph.map((chunk) => [chunk.file, chunk]))
  const total = (list: Iterable<string>) => [...list].reduce((sum, file) => sum + size(file), 0)

  function closure(file: string, seen = new Set<string>()): Set<string> {
    if (seen.has(file)) return seen
    seen.add(file)
    for (const next of byFile.get(file)?.imports ?? []) closure(next, seen)
    return seen
  }

  const entry = new Set<string>()
  for (const chunk of graph) if (chunk.isEntry) closure(chunk.file, entry)
  if (entry.size === 0) throw new Error('No entry chunk in the bundle graph: build the site first.')

  const firstLoads = graph
    .filter((chunk) => chunk.route)
    .map((chunk) => total(closure(chunk.file, new Set(entry))))

  const using = (library: string) =>
    graph
      .filter((chunk) => chunk.modules.some((id) => id.includes(`/node_modules/${library}/`)))
      .map((chunk) => chunk.file)

  return {
    'first load JS': Math.max(total(entry), ...firstLoads),
    motion: total(using('gsap')),
    physics: total(using('planck')),
    CSS: total(files.filter((file) => file.endsWith('.css'))),
    fonts: total(files.filter((file) => file.endsWith('.woff2'))),
  }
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
  if (failed.length > 0) process.exit(1)
}

if (process.argv[1] === import.meta.filename) main(process.argv[2] ?? 'apps/web')
