import { describe, expect, it, vi } from 'vitest'
import { cleanText, watchErrors } from '../src/error-report'

const origin = 'https://badrylabs.com'

describe('cleanText', () => {
  it('drops what may have been typed: quoted text, queries, addresses, numbers', () => {
    expect(cleanText(`Unexpected token 'H', "Halo, toko saya" is not valid JSON`)).toBe(
      `Unexpected token 'H', "…" is not valid JSON`,
    )
    expect(cleanText('Unexpected token, "{"a":"rahasia",}" is not valid')).not.toContain('rahasia')
    expect(cleanText('cut off: "rahasia saya')).not.toContain('rahasia')
    expect(cleanText("'toko bu ani' is not a valid selector")).not.toContain('toko')
    expect(cleanText('sari@contoh.id at +62 852-4430-4050')).toBe('[redacted] at [redacted]')
    expect(cleanText('GET https://x.test/a?q=rahasia#b failed')).toBe('GET [link] failed')
  })

  it('keeps the name of a property', () => {
    expect(cleanText("Cannot read properties of undefined (reading 'foo')")).toBe(
      "Cannot read properties of undefined (reading 'foo')",
    )
  })
})

function open() {
  const page = Object.assign(new EventTarget(), {
    location: { origin, pathname: '/ngobrol' },
  })
  const send = vi.fn()
  const report = watchErrors('0.1.0+abc', page, send)
  const sent = () => send.mock.calls.map(([body]) => JSON.parse(body as string))
  const fail = (error: unknown, filename = `${origin}/assets/main.js?v=1`, lineno = 7) =>
    page.dispatchEvent(Object.assign(new Event('error'), { error, filename, lineno }))
  const reject = (reason: unknown) =>
    page.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }))
  return { send, sent, fail, reject, report }
}

const thrownAt = (url: string, message = 'boom') =>
  Object.assign(new TypeError(message), { stack: `TypeError: ${message}\n    at f (${url}:3:9)` })

describe('watchErrors', () => {
  it('sends where it broke, without a query, once per kind', () => {
    const tab = open()
    tab.fail(new TypeError('boom'))
    tab.fail(new TypeError('boom'))
    expect(tab.sent()).toEqual([
      {
        message: 'TypeError: boom',
        script: '/assets/main.js',
        line: 7,
        path: '/ngobrol',
        version: '0.1.0+abc',
      },
    ])
  })

  it('sends a rejected promise and a caught render error from their stack', () => {
    const tab = open()
    tab.reject(thrownAt(`${origin}/assets/a.js`))
    tab.report(thrownAt(`${origin}/assets/b.js`))
    expect(tab.sent()).toMatchObject([
      { script: '/assets/a.js', line: 3 },
      { script: '/assets/b.js', line: 3 },
    ])
  })

  it('stops after five kinds', () => {
    const tab = open()
    for (let line = 1; line <= 9; line++) tab.fail(new Error('x'), undefined, line)
    expect(tab.send).toHaveBeenCalledTimes(5)
  })

  it('drops extensions, other origins and what has no place', () => {
    const tab = open()
    tab.fail(new Error('a'), 'chrome-extension://abcdef/content.js')
    tab.fail(new Error('b'), 'https://cdn.example.com/x.js')
    tab.fail(null, '', 0)
    tab.reject(thrownAt('moz-extension://abc/x.js'))
    tab.reject('typed by the visitor')
    expect(tab.send).not.toHaveBeenCalled()
  })

  it('never sends a thrown value that is no error', () => {
    const tab = open()
    tab.fail('rahasia saya')
    expect(tab.sent()).toMatchObject([{ message: 'Thrown string' }])
  })

  it('never throws itself', () => {
    const tab = open()
    tab.send.mockImplementation(() => {
      throw new Error('no beacon')
    })
    expect(() => tab.report(thrownAt(`${origin}/a.js`))).not.toThrow()
  })
})
