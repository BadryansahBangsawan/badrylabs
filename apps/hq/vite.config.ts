import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { bindings } from 'cf/config'
import { defineConfig } from 'vite'
import { buildDefines } from '../../scripts/build-info.ts'

// Cloudflare's published test secret, which passes the test site key of web. Only `vite dev` gets
// it: a secret that no binding declares is not read from `.dev.vars`, and a build never holds it.
const localSecrets = {
  TURNSTILE_SECRET_KEY: bindings.text('1x0000000000000000000000000000000AA'),
}

export default defineConfig(({ command, isPreview }) => ({
  define: {
    ...buildDefines(import.meta.dirname),
    // `HQ_SAMPLES=1 bun dev` shows invented data and asks for no sign-in. A build never can.
    __HQ_SAMPLES__: JSON.stringify(
      command === 'serve' && !isPreview && process.env.HQ_SAMPLES === '1',
    ),
  },
  resolve: { tsconfigPaths: true },
  server: { port: 3001, strictPort: true },
  plugins: [
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      inspectorPort: false,
      config: (loaded) => {
        const { worker } = loaded
        if (command !== 'serve' || isPreview || !worker) return loaded
        return { ...loaded, worker: { ...worker, env: { ...worker.env, ...localSecrets } } }
      },
      // The browser tests keep a database of their own.
      ...(process.env.HQ_STATE && { persistState: { path: process.env.HQ_STATE } }),
    }),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
  ],
}))
