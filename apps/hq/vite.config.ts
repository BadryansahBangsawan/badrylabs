import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { buildDefines } from '../../scripts/build-info.ts'

export default defineConfig(({ command, isPreview }) => ({
  define: {
    ...buildDefines(import.meta.dirname),
    // `vite dev` shows sample data until the API answers; a build only when asked for by name.
    __HQ_SAMPLES__: JSON.stringify(
      (command === 'serve' && !isPreview) || process.env.HQ_SAMPLES === '1',
    ),
  },
  resolve: { tsconfigPaths: true },
  server: { port: 3001, strictPort: true },
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' }, inspectorPort: false }),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
  ],
}))
