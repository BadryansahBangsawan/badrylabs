type Level = 'info' | 'warn' | 'error' | 'debug' | 'success'

const SECRETS = [
  // Email addresses.
  /[^\s/"'<>]+(@|%40)[^\s/"'<>]+\.[a-z]{2,}/gi,
  // Phone numbers.
  /(\+|\b)\d[\d\s.-]{7,}\d\b/g,
  // Tokens, hashes and keys.
  /[A-Za-z0-9_+=%.-]{24,}/g,
]

export const redact = (text: string) =>
  SECRETS.reduce((clean, pattern) => clean.replace(pattern, '[redacted]'), text)

/** One JSON object per line, which Workers Logs indexes by field. */
export function log(level: Level, message: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, message, ...fields })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}
