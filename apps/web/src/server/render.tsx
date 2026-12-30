import {
  defineHandlerCallback,
  getSsrStatus,
  RouterServer,
} from '@tanstack/react-router/ssr/server'
import { renderToString } from 'react-dom/server'

/**
 * Renders a page as a finished document. Start's own handler appends the state React needs to
 * hydrate; nothing on the site hydrates, so that state would only be weight.
 */
export const renderDocument = defineHandlerCallback(({ router, responseHeaders }) => {
  try {
    const html = renderToString(<RouterServer router={router} />)
    responseHeaders.set('content-type', 'text/html; charset=utf-8')
    return new Response(`<!DOCTYPE html>${html}`, {
      status: getSsrStatus(router),
      headers: responseHeaders,
    })
  } finally {
    router.serverSsr?.cleanup()
  }
})
