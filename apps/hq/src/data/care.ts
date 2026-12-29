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
import { get, write } from './client'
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
  write<SettingsAnswer>('PUT', '/api/v1/settings', input)

export const changePassword = (input: PasswordChange) =>
  write('POST', '/api/v1/security/password', input)

export const startAuthenticator = (input: PasswordCheck) =>
  write<AuthenticatorSetup>('POST', '/api/v1/security/authenticator', input)

export const confirmAuthenticator = (input: AuthenticatorCheck) =>
  write<RecoveryCodes>('POST', '/api/v1/security/authenticator/verify', input)

export const createRecoveryCodes = (input: PasswordCheck) =>
  write<RecoveryCodes>('POST', '/api/v1/security/recovery-codes', input)

export const signOutDevice = (id: string) =>
  write('DELETE', `/api/v1/sessions/${encodeURIComponent(id)}`)

export const signOutEverywhere = () => write('DELETE', '/api/v1/sessions')

export const signOut = () => write('POST', '/api/auth/sign-out', {})
