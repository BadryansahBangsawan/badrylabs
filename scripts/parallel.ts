/** `bun scripts/parallel.ts lint types test`: runs root scripts side by side. */
import { spawn } from 'node:child_process'

export interface Task {
  name: string
  command: string[]
  cwd?: string
}

function run({ name, command, cwd }: Task, write: (text: string) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const [program = '', ...args] = command
    const output: string[] = []
    const child = spawn(program, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    const keep = (data: Buffer) => output.push(data.toString())
    child.stdout.on('data', keep)
    child.stderr.on('data', keep)
    child.on('error', (error) => output.push(`${error.message}\n`))
    // Printed in one piece when the task ends, so two tasks never mix their lines.
    child.on('close', (code) => {
      write(`\n${code === 0 ? '✓' : '✗'} ${name}\n${output.join('')}`)
      resolve(code === 0)
    })
  })
}

/** Runs every task to its end and returns the names of those that failed. */
export async function runAll(
  tasks: Task[],
  write: (text: string) => void = (text) => process.stdout.write(text),
): Promise<string[]> {
  const passed = await Promise.all(tasks.map((task) => run(task, write)))
  const failed = tasks.filter((_task, index) => !passed[index]).map((task) => task.name)
  if (failed.length > 0) write(`\nFailed: ${failed.join(', ')}\n`)
  return failed
}

if (process.argv[1] === import.meta.filename) {
  const tasks = process.argv.slice(2).map((name) => ({ name, command: ['bun', 'run', name] }))
  if ((await runAll(tasks)).length > 0) process.exit(1)
}
