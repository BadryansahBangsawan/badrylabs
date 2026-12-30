import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fcmSender, forgetAccessToken } from '../src/server/monitor/fcm'

/** A service account with a key made for the test; Google is never called. */
let secret: string
let publicKey: CryptoKey

const base64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const fromUrl = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  publicKey = pair.publicKey
  const pkcs8 = (await crypto.subtle.exportKey('pkcs8', pair.privateKey)) as ArrayBuffer
  secret = JSON.stringify({
    project_id: 'proyek-test',
    private_key_id: 'kunci-1',
    client_email: 'push@proyek-test.iam.gserviceaccount.com',
    private_key: `-----BEGIN PRIVATE KEY-----\n${base64(pkcs8)}\n-----END PRIVATE KEY-----\n`,
  })
})
beforeEach(forgetAccessToken)

const NOW = Date.parse('2026-12-29T03:00:00Z')

function google(answer: () => Response = () => Response.json({ name: 'ok' })) {
  const calls: { url: string; init: RequestInit }[] = []
  let tokens = 0
  const post = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    if (url === 'https://oauth2.googleapis.com/token') {
      return Response.json({ access_token: `token-${++tokens}`, expires_in: 3600 })
    }
    return answer()
  }) as unknown as typeof fetch
  return { calls, post }
}

const data = { kind: 'server_down', title: 'Mati', body: '' }
const bodyOf = (init: RequestInit) => JSON.parse(String(init.body))
const failure = (status: number, error: object) => () => Response.json({ error }, { status })
const fcmError = (errorCode: string) => [
  { '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode },
]

describe('a message to FCM', () => {
  it('asks for a token with a signed assertion, then sends the data only', async () => {
    const { calls, post } = google()
    const result = await fcmSender(secret, post, () => NOW)('address-1', data, true)
    expect(result).toBe('sent')

    const form = new URLSearchParams(String(calls[0]?.init.body))
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer')
    const [header = '', claims = '', signature = ''] = (form.get('assertion') ?? '').split('.')
    const json = (part: string) => JSON.parse(new TextDecoder().decode(fromUrl(part)))
    expect(json(header)).toEqual({ alg: 'RS256', typ: 'JWT', kid: 'kunci-1' })
    expect(json(claims)).toEqual({
      iss: 'push@proyek-test.iam.gserviceaccount.com',
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: NOW / 1000,
      exp: NOW / 1000 + 3600,
    })
    const signed = new TextEncoder().encode(`${header}.${claims}`)
    expect(
      await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, fromUrl(signature), signed),
    ).toBe(true)

    expect(calls[1]?.url).toBe('https://fcm.googleapis.com/v1/projects/proyek-test/messages:send')
    expect(new Headers(calls[1]?.init.headers).get('authorization')).toBe('Bearer token-1')
    expect(bodyOf(calls[1]?.init as RequestInit)).toEqual({
      message: { token: 'address-1', data, android: { priority: 'HIGH' } },
    })
  })

  it('has normal priority when it is not urgent', async () => {
    const { calls, post } = google()
    await fcmSender(secret, post, () => NOW)('address-1', data, false)
    expect(bodyOf(calls[1]?.init as RequestInit).message.android).toEqual({ priority: 'NORMAL' })
  })

  it('keeps the access token until five minutes before it ends', async () => {
    const { calls, post } = google()
    let now = NOW
    const send = fcmSender(secret, post, () => now)
    const asked = () => calls.filter((call) => call.url.includes('oauth2')).length
    await send('a', data, false)
    now = NOW + 54 * 60_000
    await send('a', data, false)
    expect(asked()).toBe(1)
    now = NOW + 56 * 60_000
    await send('a', data, false)
    expect(asked()).toBe(2)
  })

  it('asks for a new token after FCM refused one', async () => {
    let status = 401
    const { calls, post } = google(() => new Response('{}', { status }))
    const send = fcmSender(secret, post, () => NOW)
    await expect(send('a', data, false)).rejects.toThrow('fcm http 401')
    status = 200
    await send('a', data, false)
    expect(calls.filter((call) => call.url.includes('oauth2'))).toHaveLength(2)
  })

  it.each([
    ['unregistered', 404, { details: fcmError('UNREGISTERED') }],
    [
      'no registration token',
      400,
      {
        message: 'The registration token is not a valid FCM registration token',
        details: fcmError('INVALID_ARGUMENT'),
      },
    ],
    ['a bad token field', 400, { details: [{ fieldViolations: [{ field: 'message.token' }] }] }],
  ])('calls an address dead that is %s', async (_, status, error) => {
    const { post } = google(failure(status, error))
    expect(await fcmSender(secret, post, () => NOW)('a', data, false)).toBe('dead')
  })

  it.each([
    [400, { details: [{ fieldViolations: [{ field: 'message.data[0].value' }] }] }],
    [400, { message: 'Message is too big', details: fcmError('INVALID_ARGUMENT') }],
    [403, { details: fcmError('SENDER_ID_MISMATCH') }],
    [404, { message: 'project not found' }],
    [429, { details: fcmError('QUOTA_EXCEEDED') }],
    [503, { details: fcmError('UNAVAILABLE') }],
  ])('throws on %i, so the address stays and it is tried again', async (status, error) => {
    const { post } = google(failure(status, error))
    await expect(fcmSender(secret, post, () => NOW)('a', data, false)).rejects.toThrow(
      `fcm http ${status}`,
    )
  })

  it('does not repeat a broken secret in its error', async () => {
    for (const broken of ['{"private_key":"sangat-rahasia"', '{"private_key":"sangat-rahasia"}']) {
      const send = fcmSender(broken, google().post, () => NOW)
      await expect(send('a', data, false)).rejects.toThrow(/^fcm service account is not usable$/)
    }
  })
})
