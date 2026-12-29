import { describe, expect, it, vi } from 'vitest'
import { isNewBuild, watchVersion } from '../src/version-watcher'

const running = { version: '1.0.0', commit: 'aaa' }

describe('isNewBuild', () => {
  it('is false while the server runs the same build', () => {
    expect(isNewBuild(running, { version: '1.0.0', commit: 'aaa' })).toBe(false)
  })

  it('is true after a deploy, also one without a version bump', () => {
    expect(isNewBuild(running, { version: '1.0.0', commit: 'bbb' })).toBe(true)
    expect(isNewBuild(running, { version: '1.0.1', commit: 'aaa' })).toBe(true)
  })

  it('ignores an answer that is not a build stamp', () => {
    for (const answer of [null, 'ok', {}, { version: '2.0.0' }, { error: { code: 'x' } }]) {
      expect(isNewBuild(running, answer)).toBe(false)
    }
  })
})

function setup(served: () => Promise<unknown>) {
  const page = new EventTarget()
  let navigate: (href: string) => void = () => {}
  const reload = vi.fn()
  const fetchHealth = vi.fn(served)
  const stop = watchVersion({
    running,
    page,
    fetchHealth,
    reload,
    onNavigate: (listener) => {
      navigate = listener
      return () => {
        navigate = () => {}
      }
    },
  })
  return { page, reload, fetchHealth, stop, navigate: (href: string) => navigate(href) }
}

describe('watchVersion', () => {
  it('checks on focus and reloads at the next navigation, not before', async () => {
    const tab = setup(async () => ({ version: '1.0.0', commit: 'bbb' }))
    tab.page.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(tab.fetchHealth).toHaveBeenCalledOnce())
    await Promise.resolve()
    expect(tab.reload).not.toHaveBeenCalled()
    tab.navigate('/situs')
    expect(tab.reload).toHaveBeenCalledWith('/situs')
    tab.stop()
  })

  it('checks every 10 minutes and stops when told to', async () => {
    vi.useFakeTimers()
    const tab = setup(async () => running)
    await vi.advanceTimersByTimeAsync(600_000 - 1)
    expect(tab.fetchHealth).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(tab.fetchHealth).toHaveBeenCalledOnce()
    tab.stop()
    tab.page.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(600_000)
    expect(tab.fetchHealth).toHaveBeenCalledOnce()
    vi.useRealTimers()
  })

  it('keeps the tab as it is when the check fails', async () => {
    const tab = setup(async () => {
      throw new Error('offline')
    })
    tab.page.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(tab.fetchHealth).toHaveBeenCalled())
    await Promise.resolve()
    tab.navigate('/situs')
    expect(tab.reload).not.toHaveBeenCalled()
    tab.stop()
  })
})
