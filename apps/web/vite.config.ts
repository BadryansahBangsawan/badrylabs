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
      inspectorPort: Number(process.env.INSPECTOR_PORT ?? 9229),
    }),
    tanstackStart({ client: { entry: 'client/main.ts' } }),
    viteReact(),
    tailwindcss(),
    bundleGraph(import.meta.dirname),
  ],
})
