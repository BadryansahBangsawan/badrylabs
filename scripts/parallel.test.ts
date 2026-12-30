import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runAll } from './parallel'

const node = (name: string, script: string) => ({ name, command: [process.execPath, '-e', script] })

describe('runAll', () => {
  it('runs the tasks side by side', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'parallel-'))
    const flag = JSON.stringify(join(dir, 'flag'))
    // The first task only ends once the second has run, so running them in turn would hang.
    const waits = `const fs = require('node:fs'); const end = Date.now() + 4000;
      while (!fs.existsSync(${flag})) if (Date.now() > end) process.exit(1)`
    const writes = `require('node:fs').writeFileSync(${flag}, '')`
    const failed = await runAll([node('waits', waits), node('writes', writes)], () => {})
    expect(failed).toEqual([])
    rmSync(dir, { recursive: true })
  })

  it('names what failed and shows its output, after every task finished', async () => {
    let log = ''
    const failed = await runAll(
      [
        node('lint', 'process.exit(0)'),
        node('types', 'console.error("TS2322 wrong type"); process.exit(2)'),
        { name: 'missing', command: ['no-such-command-here'] },
      ],
      (text) => {
        log += text
      },
    )
    expect(failed).toEqual(['types', 'missing'])
    expect(log).toContain('TS2322 wrong type')
    expect(log).toContain('✗ types')
    expect(log).toContain('✓ lint')
  })
})
