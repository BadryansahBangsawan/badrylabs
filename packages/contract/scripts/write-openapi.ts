import { openApiDocument } from '../src/openapi'

const file = new URL('../openapi.json', import.meta.url)
const next = `${JSON.stringify(openApiDocument(), null, 2)}\n`

if (process.argv.includes('--check')) {
  if ((await Bun.file(file).text()) !== next) {
    console.error('openapi.json is stale: run `bun run openapi:write` in packages/contract')
    process.exit(1)
  }
} else {
  await Bun.write(file, next)
}
