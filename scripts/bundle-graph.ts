import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import type { Chunk } from './size-budget'

/** Writes which client chunk holds what, outside the public assets, for the size budgets. */
export function bundleGraph(appDir: string): Plugin {
  return {
    name: 'badrylabs:bundle-graph',
    applyToEnvironment: (environment) => environment.name === 'client',
    generateBundle(_options, bundle) {
      const graph: Chunk[] = Object.values(bundle).flatMap((output) =>
        output.type === 'chunk'
          ? [
              {
                file: output.fileName,
                isEntry: output.isEntry,
                route: output.facadeModuleId?.includes('/src/routes/') ?? false,
                imports: output.imports,
                modules: output.moduleIds,
              },
            ]
          : [],
      )
      mkdirSync(join(appDir, '.cloudflare'), { recursive: true })
      writeFileSync(join(appDir, '.cloudflare/bundle-graph.json'), JSON.stringify(graph))
    },
  }
}
