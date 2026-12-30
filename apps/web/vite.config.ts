import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { buildDefines } from '../../scripts/build-info.ts'
import { bundleGraph } from '../../scripts/bundle-graph.ts'

export default defineConfig({
  define: buildDefines(import.meta.dirname),
  resolve: { tsconfigPaths: true },
  server: { port: 3000, strictPort: true },
  plugins: [
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      inspectorPort: false,
      // hq's local state, so what `bun dev` publishes there is what web reads here.
      persistState: { path: '../hq/.cloudflare/state' },
    }),
    tanstackStart({ client: { entry: 'client/main.ts' } }),
    viteReact(),
    tailwindcss(),
    bundleGraph(import.meta.dirname),
  ],
})
