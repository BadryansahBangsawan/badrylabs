import type { Alerts, AppSlug, SettingsInput } from '@badrylabs/contract'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type {
  AuthenticatorCheck,
  AuthenticatorSetup,
  HistoryActor,
  HistoryPage,
  PasswordChange,
  PasswordCheck,
  RecoveryCodes,
  SettingsAnswer,
  SignedInDevices,
} from './care-contract'
import { change, get } from './client'
import { CHECK_INTERVAL_MS } from './overview'

export const alertsQuery = queryOptions({
  queryKey: ['alerts'],
  queryFn: ({ signal }) => get<Alerts>('/api/v1/alerts', signal),
  staleTime: 60_000,
  refetchInterval: CHECK_INTERVAL_MS,
})

const HISTORY_PAGE_SIZE = 20

export function historyQuery({ app, actor }: { app?: AppSlug; actor?: HistoryActor }) {
  return infiniteQueryOptions({
    queryKey: ['history', { app: app ?? null, actor: actor ?? null }],
    queryFn: ({ pageParam, signal }) => {
      const query = new URLSearchParams({
        ...(app && { app }),
        ...(actor && { actor }),
        page: String(pageParam),
        pageSize: String(HISTORY_PAGE_SIZE),
      })
      return get<HistoryPage>(`/api/v1/history?${query}`, signal)
    },
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, total }) => (page * pageSize < total ? page + 1 : null),
    staleTime: 60_000,
    // Would ask for every page that was scrolled to, one after the other.
    refetchOnWindowFocus: false,
  })
}

export const settingsQuery = queryOptions({
  queryKey: ['settings'],
  queryFn: ({ signal }) => get<SettingsAnswer>('/api/v1/settings', signal),
  staleTime: 60_000,
})

export const devicesQuery = queryOptions({
  queryKey: ['devices'],
  queryFn: ({ signal }) => get<SignedInDevices>('/api/v1/sessions', signal),
  // Who is signed in is looked at to be sure, so never from memory.
  staleTime: 0,
  gcTime: 0,
})

export const saveSettings = (input: SettingsInput) =>
  change<SettingsAnswer>('PUT', '/api/v1/settings', input)

export const changePassword = (input: PasswordChange) =>
  change('POST', '/api/v1/security/password', input)

export const startAuthenticator = (input: PasswordCheck) =>
  change<AuthenticatorSetup>('POST', '/api/v1/security/authenticator', input)

export const confirmAuthenticator = (input: AuthenticatorCheck) =>
  change<RecoveryCodes>('POST', '/api/v1/security/authenticator/verify', input)

export const createRecoveryCodes = (input: PasswordCheck) =>
  change<RecoveryCodes>('POST', '/api/v1/security/recovery-codes', input)

export const signOutDevice = (id: string) =>
  change('DELETE', `/api/v1/sessions/${encodeURIComponent(id)}`)

export const signOutEverywhere = () => change('DELETE', '/api/v1/sessions')

export const signOut = () => change('POST', '/api/auth/sign-out', {})
