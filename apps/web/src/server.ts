import { createStartHandler } from '@tanstack/react-start/server'
import { withHealth } from './server/health'
import { withErrorShape } from './server/not-found'
import { renderDocument } from './server/render'

const app = createStartHandler(renderDocument)

export default { fetch: withHealth(withErrorShape((request) => app(request))) }
