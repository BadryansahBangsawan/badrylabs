/**
 * Google as the Play job sees it, with made-up answers in the shapes of the documentation. Nothing
 * here ever reaches Google.
 */

const base64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)))

/** A service account with a key made for the test. */
export async function serviceAccount() {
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
  const pkcs8 = (await crypto.subtle.exportKey('pkcs8', pair.privateKey)) as ArrayBuffer
  return JSON.stringify({
    private_key_id: 'kunci-1',
    client_email: 'play@proyek-test.iam.gserviceaccount.com',
    private_key: `-----BEGIN PRIVATE KEY-----\n${base64(pkcs8)}\n-----END PRIVATE KEY-----\n`,
  })
}

/** Play writes its monthly reports as UTF-16 with a byte order mark. */
export function utf16(text: string) {
  const bytes = new Uint8Array(2 + text.length * 2)
  bytes.set([0xff, 0xfe])
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < text.length; i++) view.setUint16(2 + i * 2, text.charCodeAt(i), true)
  return bytes
}

const INSTALLS =
  'Date,Package Name,Current Device Installs,Daily Device Installs,Installs on active devices\r\n'
const RATINGS = 'Date,Package Name,Daily Average Rating,Total Average Rating\r\n'

export const review = (id: string, stars: number, text: string, modified: string) => ({
  reviewId: id,
  authorName: 'Nama Penulis Rahasia',
  comments: [
    {
      userComment: {
        text,
        lastModified: { seconds: String(Date.parse(modified) / 1000), nanos: 0 },
        starRating: stars,
        appVersionCode: 1016,
        appVersionName: '0.3.0',
      },
    },
  ],
})

export interface Google {
  crash: string
  anr: string
  installs: number
  rating: string
  reviews: object[]
  issues: object[]
  /** Answers instead of the normal one for every address that holds the key. */
  broken: Record<string, () => Response | Promise<Response>>
  asked: URL[]
  scopes: string[]
}

export const normal = (): Google => ({
  crash: '0.004',
  anr: '0.001',
  installs: 142,
  rating: '4.60',
  reviews: [review('gp:5', 5, '\tBagus, absen jadi nggak ribet.', '2026-12-28T03:00:00Z')],
  issues: [
    {
      name: 'apps/id.catatkerja.app/1',
      type: 'CRASH',
      cause: 'java.lang.IllegalStateException',
      location: 'id.catatkerja.app.MainActivity.onCreate',
      errorReportCount: '9',
      distinctUsers: '5',
      lastOsVersion: { apiLevel: '28' },
      lastAppVersion: { versionCode: '1016' },
    },
  ],
  broken: {},
  asked: [],
  scopes: [],
})

const day = (year: number, month: number, date: number) => ({
  year,
  month,
  day: date,
  timeZone: { id: 'America/Los_Angeles' },
})

export const googleFetch =
  (google: () => Google) =>
  async (input: unknown, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input))
    const state = google()
    state.asked.push(url)
    if (url.host === 'oauth2.googleapis.com') {
      const assertion = new URLSearchParams(String(init?.body)).get('assertion') ?? ''
      const claims = atob((assertion.split('.')[1] ?? '').replaceAll('-', '+').replaceAll('_', '/'))
      state.scopes.push((JSON.parse(claims) as { scope: string }).scope)
      return state.broken.token?.() ?? Response.json({ access_token: 't', expires_in: 3600 })
    }
    const address = decodeURIComponent(url.href)
    const broken = Object.entries(state.broken).find(([key]) => address.includes(key))
    if (broken) return broken[1]()
    const other = address.includes('id.catatsaldo.app')
    // An app that is not in Play yet is unknown to every part.
    if (other) return new Response('{}', { status: 404 })
    if (url.host === 'storage.googleapis.com') {
      if (!address.includes('_202612_overview.csv')) return new Response('', { status: 404 })
      const body = address.includes('/installs/')
        ? `${INSTALLS}2026-12-23,id.catatkerja.app,0,3,${state.installs - 2}\r\n2026-12-24,id.catatkerja.app,0,2,${state.installs}\r\n`
        : `${RATINGS}2026-12-23,id.catatkerja.app,NA,4.50\r\n2026-12-24,id.catatkerja.app,5.00,${state.rating}\r\n`
      return new Response(utf16(body))
    }
    if (url.pathname.endsWith('/reviews')) return Response.json({ reviews: state.reviews })
    if (url.pathname.endsWith('/errorIssues:search')) {
      return Response.json({ errorIssues: state.issues })
    }
    const crash = url.pathname.includes('crashRateMetricSet')
    if (url.pathname.endsWith(':query')) {
      const metric = crash
        ? 'userPerceivedCrashRate7dUserWeighted'
        : 'userPerceivedAnrRate7dUserWeighted'
      return Response.json({
        rows: [
          {
            aggregationPeriod: 'DAILY',
            startTime: day(2026, 12, 27),
            metrics: [{ metric, decimalValue: { value: crash ? state.crash : state.anr } }],
          },
        ],
      })
    }
    return Response.json({
      name: url.pathname,
      freshnessInfo: {
        freshnesses: [{ aggregationPeriod: 'DAILY', latestEndTime: day(2026, 12, 28) }],
      },
    })
  }
