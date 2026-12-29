import type { Page } from '@playwright/test'

export const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js*'

/**
 * Stands in for Cloudflare's script: it hands out `token-1`, then `token-2` after a reset, and
 * keeps the options it was drawn with in `window.widget` for a test to call.
 */
const STUB = `(() => {
  let count = 0
  const widget = (window.widget = { options: undefined, resets: 0 })
  widget.issue = () => widget.options.callback('token-' + ++count)
  window.turnstile = {
    render(box, options) {
      widget.options = options
      box.append(document.createElement('input'))
      box.firstChild.type = 'hidden'
      if (!window.holdToken) setTimeout(widget.issue)
      return 'widget-1'
    },
    reset() {
      widget.resets++
      setTimeout(widget.issue)
    },
  }
})()`

export const stubTurnstile = (page: Page) =>
  page.route(SCRIPT, (route) => route.fulfill({ contentType: 'text/javascript', body: STUB }))
