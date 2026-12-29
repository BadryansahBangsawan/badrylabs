import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { sendStory } from '../../server/hq'
import { notFound } from '../../server/not-found'

export const Route = createFileRoute('/api/stories')({
  server: {
    handlers: {
      // Closed outside `bun dev` until hq checks Turnstile and a rate limit, so that no
      // deployed build takes unprotected posts.
      POST: ({ request }) => (import.meta.env.DEV ? sendStory(env.HQ, request) : notFound()),
    },
  },
})
