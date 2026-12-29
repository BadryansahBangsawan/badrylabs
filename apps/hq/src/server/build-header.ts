import { BUILD_HEADER } from '@badrylabs/ui/version'

type Fetch = (request: Request) => Response | Promise<Response>

/** Every answer names the build that made it, so an open tab can tell that it is an old one. */
export function withBuildHeader(app: Fetch) {
  return async (request: Request): Promise<Response> => {
    const answer = await app(request)
    const response = new Response(answer.body, answer)
    response.headers.set(BUILD_HEADER, __APP_COMMIT__)
    return response
  }
}
