import { describe, expect, it, vi } from 'vitest'
import { BUILD_HEADER, watchVersion } from '../src/version-watcher'

const served = (build?: string) =>
  new Response(null, { headers: build ? { [BUILD_HEADER]: build } : {} })

function setup(stored = new Map<string, string>()) {
  const page = Object.assign(new EventTarget(), { location: { href: 'https://hq.test/' } })
  let navigate: (href: string) => void = () => {}
  const reload = vi.fn()
  const running = { writing: false, reading: false }
  const tab = watchVersion({
    running: 'aaa',
    page,
    reload,
    writing: () => running.writing,
    reading: () => running.reading,
    storage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => void stored.set(key, value),
    },
    onNavigate: (listener) => {
      navigate = listener
      return () => {
        navigate = () => {}
      }
    },
  })
  const type = (value: string, more: object = {}) => {
    const field = Object.assign(new EventTarget(), {
      value,
      type: 'text',
      isConnected: true,
      ...more,
    })
    page.dispatchEvent(Object.defineProperty(new Event('input'), 'target', { value: field }))
    return field
  }
  const gone = () => page.dispatchEvent(new Event('vite:preloadError'))
  return { ...tab, running, reload, type, gone, navigate: (href: string) => navigate(href) }
}

describe('a newer build', () => {
  it('is learned from an answer and loaded at the next navigation, not before', () => {
    const tab = setup()
    tab.read(served('aaa'))
    tab.read(served())
    tab.navigate('/a')
    expect(tab.reload).not.toHaveBeenCalled()
    tab.read(served('bbb'))
    expect(tab.reload).not.toHaveBeenCalled()
    tab.navigate('/situs')
    expect(tab.reload).toHaveBeenCalledExactlyOnceWith('/situs')
  })

  it('hands the answer on', () => {
    const answer = served('bbb')
    expect(setup().read(answer)).toBe(answer)
  })

  it('waits while a request runs', () => {
    const tab = setup()
    tab.read(served('bbb'))
    tab.running.writing = true
    tab.navigate('/a')
    tab.running.writing = false
    tab.running.reading = true
    tab.navigate('/b')
    expect(tab.reload).not.toHaveBeenCalled()
    tab.running.reading = false
    tab.navigate('/c')
    expect(tab.reload).toHaveBeenCalledWith('/c')
  })

  it('waits while a form holds unsaved words', () => {
    const tab = setup()
    tab.read(served('bbb'))
    const field = tab.type('halo')
    tab.navigate('/a')
    expect(tab.reload).not.toHaveBeenCalled()
    field.isConnected = false
    tab.navigate('/b')
    expect(tab.reload).toHaveBeenCalledWith('/b')
  })
})

describe('a script file that is gone', () => {
  it('leads to one reload of the page being opened, never to a second', () => {
    const stored = new Map<string, string>()
    const tab = setup(stored)
    tab.navigate('/situs')
    tab.gone()
    tab.gone()
    expect(tab.reload).toHaveBeenCalledExactlyOnceWith('/situs')
    // The same build again after the reload: its files are still missing.
    const again = setup(stored)
    again.gone()
    expect(again.reload).not.toHaveBeenCalled()
  })

  it('does not take unsaved words or a running save with it', () => {
    const tab = setup()
    tab.type('halo')
    tab.gone()
    const saving = setup()
    saving.running.writing = true
    saving.gone()
    expect(tab.reload).not.toHaveBeenCalled()
    expect(saving.reload).not.toHaveBeenCalled()
  })
})
