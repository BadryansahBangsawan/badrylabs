/** Errors in the owner's browser reach the owner too. Returns `undefined` on the server. */
import { watchErrors } from '@badrylabs/ui/report'

export const reportError =
  typeof window === 'undefined' ? undefined : watchErrors(`${__APP_VERSION__}+${__APP_COMMIT__}`)
