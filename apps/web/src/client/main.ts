/**
 * The one script of the site, small on purpose: it works on markup the server sent and loads the
 * heavy parts after the first paint. Add a behaviour as a module of its own and start it here.
 */
import { followWorlds } from './top-bar'

followWorlds()
