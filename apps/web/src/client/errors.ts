/** Errors in the visitor's browser go to the owner. Imported first, so it hears the others. */
import { watchErrors } from '@badrylabs/ui/report'

watchErrors(`${__APP_VERSION__}+${__APP_COMMIT__}`)
