import { WorkerEntrypoint } from 'cloudflare:workers'
import { onError, withRequestLog } from './log'
import { siteApi } from './site-api'

siteApi.onError(onError)

/**
 * The door of the public site. A named entrypoint is reachable through a service binding only,
 * so `/api/public` needs no secret and does not exist on hq's public address.
 */
export class SiteEntrypoint extends WorkerEntrypoint<Env> {
  fetch(request: Request) {
    return withRequestLog((logged) => siteApi.fetch(logged, this.env))(request)
  }
}
