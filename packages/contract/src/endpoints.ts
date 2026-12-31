/** Every row of the API table in `docs/architecture.md`. `openapi.json` is generated from this. */
import { z } from 'zod'
import { ActionRequest, OpsAction, OpsActionResult } from './actions'
import { AppSlug, Ok, OpsAppSlug } from './common'
import { AppDetails } from './details'
import { AndroidCrash } from './errors'
import {
  OpsAccountsPage,
  OpsAccountsQuery,
  OpsAudience,
  OpsAudienceQuery,
  OpsDetails,
  OpsEventsPage,
  OpsEventsQuery,
  OpsHealth,
  OpsOrganizationDetail,
  OpsOrganizationsPage,
  OpsOrganizationsQuery,
  OpsTotals,
} from './ops'
import { Overview, OverviewQuery } from './overview'
import {
  Alerts,
  AuthenticatorCheck,
  AuthenticatorSetup,
  AuthenticatorStart,
  DeviceRegistration,
  DeviceRemoval,
  Heartbeat,
  HistoryPage,
  HistoryQuery,
  PasswordChange,
  PasswordCheck,
  RecoveryCodes,
  SecurityStatus,
  Settings,
  SettingsInput,
  SignedInDevices,
} from './owner'
import { AndroidReleases } from './release'
import { Site, SiteDraft, SiteSnapshot } from './site'
import {
  PublicStory,
  PublicStoryReceipt,
  PublicVisit,
  StoriesPage,
  StoriesQuery,
  Story,
  StoryPatch,
} from './stories'

export interface Endpoint {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  /** OpenAPI form: `/stories/{id}`. */
  path: string
  /**
   * `web`: the public Worker over its service binding. `owner`: session. `hq`: app secret.
   * `public`: anyone, for answers that hold nothing private.
   */
  auth: 'web' | 'owner' | 'hq' | 'public'
  status: 200 | 201 | 204
  query?: z.ZodObject
  params?: Record<string, z.ZodType | 'string'>
  body?: z.ZodType
  response?: z.ZodType
  /** The media type of an answer that is a file. */
  file?: string
  /** Needs an `Idempotency-Key` header. */
  idempotent?: true
}

const slug = { slug: OpsAppSlug }
const id = { id: 'string' } as const

export const endpoints = {
  createStory: {
    method: 'post',
    path: '/api/public/stories',
    auth: 'web',
    status: 201,
    body: PublicStory,
    response: PublicStoryReceipt,
    idempotent: true,
  },
  recordVisit: {
    method: 'post',
    path: '/api/public/visits',
    auth: 'web',
    status: 204,
    body: PublicVisit,
  },
  getOverview: {
    method: 'get',
    path: '/api/v1/overview',
    auth: 'owner',
    status: 200,
    query: OverviewQuery,
    response: Overview,
  },
  listStories: {
    method: 'get',
    path: '/api/v1/stories',
    auth: 'owner',
    status: 200,
    query: StoriesQuery,
    response: StoriesPage,
  },
  getStory: {
    method: 'get',
    path: '/api/v1/stories/{id}',
    auth: 'owner',
    status: 200,
    params: id,
    response: Story,
  },
  updateStory: {
    method: 'patch',
    path: '/api/v1/stories/{id}',
    auth: 'owner',
    status: 200,
    params: id,
    body: StoryPatch,
    response: Story,
  },
  deleteStory: {
    method: 'delete',
    path: '/api/v1/stories/{id}',
    auth: 'owner',
    status: 200,
    params: id,
    response: Ok,
  },
  getSite: { method: 'get', path: '/api/v1/site', auth: 'owner', status: 200, response: Site },
  saveSite: {
    method: 'put',
    path: '/api/v1/site',
    auth: 'owner',
    status: 200,
    body: SiteDraft,
    response: Site,
  },
  publishSite: {
    method: 'post',
    path: '/api/v1/site/publish',
    auth: 'owner',
    status: 200,
    response: SiteSnapshot,
  },
  revertSite: {
    method: 'post',
    path: '/api/v1/site/revert',
    auth: 'owner',
    status: 200,
    response: SiteSnapshot,
  },
  getAlerts: {
    method: 'get',
    path: '/api/v1/alerts',
    auth: 'owner',
    status: 200,
    response: Alerts,
  },
  getHistory: {
    method: 'get',
    path: '/api/v1/history',
    auth: 'owner',
    status: 200,
    query: HistoryQuery,
    response: HistoryPage,
  },
  getSettings: {
    method: 'get',
    path: '/api/v1/settings',
    auth: 'owner',
    status: 200,
    response: Settings,
  },
  saveSettings: {
    method: 'put',
    path: '/api/v1/settings',
    auth: 'owner',
    status: 200,
    body: SettingsInput,
    response: Settings,
  },
  addDevice: {
    method: 'post',
    path: '/api/v1/devices',
    auth: 'owner',
    status: 200,
    body: DeviceRegistration,
    response: Ok,
  },
  removeDevice: {
    method: 'delete',
    path: '/api/v1/devices',
    auth: 'owner',
    status: 200,
    body: DeviceRemoval,
    response: Ok,
  },
  listSessions: {
    method: 'get',
    path: '/api/v1/sessions',
    auth: 'owner',
    status: 200,
    response: SignedInDevices,
  },
  signOutSession: {
    method: 'delete',
    path: '/api/v1/sessions/{id}',
    auth: 'owner',
    status: 200,
    params: id,
    response: Ok,
  },
  signOutAll: {
    method: 'delete',
    path: '/api/v1/sessions',
    auth: 'owner',
    status: 200,
    response: Ok,
  },
  getSecurity: {
    method: 'get',
    path: '/api/v1/security',
    auth: 'owner',
    status: 200,
    response: SecurityStatus,
  },
  changePassword: {
    method: 'post',
    path: '/api/v1/security/password',
    auth: 'owner',
    status: 200,
    body: PasswordChange,
    response: Ok,
  },
  startAuthenticator: {
    method: 'post',
    path: '/api/v1/security/authenticator',
    auth: 'owner',
    status: 200,
    body: AuthenticatorStart,
    response: AuthenticatorSetup,
  },
  confirmAuthenticator: {
    method: 'post',
    path: '/api/v1/security/authenticator/verify',
    auth: 'owner',
    status: 200,
    body: AuthenticatorCheck,
    response: RecoveryCodes,
  },
  createRecoveryCodes: {
    method: 'post',
    path: '/api/v1/security/recovery-codes',
    auth: 'owner',
    status: 200,
    body: PasswordCheck,
    response: RecoveryCodes,
  },
  listAccounts: {
    method: 'get',
    path: '/api/v1/apps/{slug}/accounts',
    auth: 'owner',
    status: 200,
    params: slug,
    query: OpsAccountsQuery,
    response: OpsAccountsPage,
  },
  listOrganizations: {
    method: 'get',
    path: '/api/v1/apps/{slug}/organizations',
    auth: 'owner',
    status: 200,
    params: slug,
    query: OpsOrganizationsQuery,
    response: OpsOrganizationsPage,
  },
  getAppDetails: {
    method: 'get',
    path: '/api/v1/apps/{slug}/details',
    auth: 'owner',
    status: 200,
    params: { slug: AppSlug },
    response: AppDetails,
  },
  getOrganization: {
    method: 'get',
    path: '/api/v1/apps/{slug}/organizations/{id}',
    auth: 'owner',
    status: 200,
    params: { ...slug, ...id },
    response: OpsOrganizationDetail,
  },
  listOrganizationEvents: {
    method: 'get',
    path: '/api/v1/apps/{slug}/organizations/{id}/events',
    auth: 'owner',
    status: 200,
    params: { ...slug, ...id },
    query: OpsEventsQuery,
    response: OpsEventsPage,
  },
  getAudience: {
    method: 'get',
    path: '/api/v1/apps/{slug}/audience',
    auth: 'owner',
    status: 200,
    params: slug,
    query: OpsAudienceQuery,
    response: OpsAudience,
  },
  runAction: {
    method: 'post',
    path: '/api/v1/apps/{slug}/actions',
    auth: 'owner',
    status: 200,
    params: slug,
    body: ActionRequest,
    response: OpsActionResult,
    idempotent: true,
  },
  getHeartbeat: {
    method: 'get',
    path: '/api/heartbeat',
    auth: 'public',
    status: 200,
    response: Heartbeat,
  },
  getAndroidRelease: {
    method: 'get',
    path: '/api/android/release',
    auth: 'public',
    status: 200,
    response: AndroidReleases,
  },
  getAndroidPackage: {
    method: 'get',
    path: '/api/android/release/{versionCode}',
    auth: 'public',
    status: 200,
    params: { versionCode: z.int().min(1) },
    file: 'application/vnd.android.package-archive',
  },
  reportAndroidCrash: {
    method: 'post',
    path: '/api/errors/android',
    auth: 'public',
    status: 204,
    body: AndroidCrash,
  },
  opsHealth: {
    method: 'get',
    path: '/api/ops/v1/health',
    auth: 'hq',
    status: 200,
    response: OpsHealth,
  },
  opsTotals: {
    method: 'get',
    path: '/api/ops/v1/totals',
    auth: 'hq',
    status: 200,
    response: OpsTotals,
  },
  opsAccounts: {
    method: 'get',
    path: '/api/ops/v1/accounts',
    auth: 'hq',
    status: 200,
    query: OpsAccountsQuery,
    response: OpsAccountsPage,
  },
  opsOrganizations: {
    method: 'get',
    path: '/api/ops/v1/organizations',
    auth: 'hq',
    status: 200,
    query: OpsOrganizationsQuery,
    response: OpsOrganizationsPage,
  },
  opsDetails: {
    method: 'get',
    path: '/api/ops/v1/details',
    auth: 'hq',
    status: 200,
    response: OpsDetails,
  },
  opsOrganization: {
    method: 'get',
    path: '/api/ops/v1/organizations/{id}',
    auth: 'hq',
    status: 200,
    params: id,
    response: OpsOrganizationDetail,
  },
  opsOrganizationEvents: {
    method: 'get',
    path: '/api/ops/v1/organizations/{id}/events',
    auth: 'hq',
    status: 200,
    params: id,
    query: OpsEventsQuery,
    response: OpsEventsPage,
  },
  opsAudience: {
    method: 'get',
    path: '/api/ops/v1/audience',
    auth: 'hq',
    status: 200,
    query: OpsAudienceQuery,
    response: OpsAudience,
  },
  opsAction: {
    method: 'post',
    path: '/api/ops/v1/actions',
    auth: 'hq',
    status: 200,
    body: OpsAction,
    response: OpsActionResult,
    idempotent: true,
  },
} satisfies Record<string, Endpoint>

export type OperationId = keyof typeof endpoints
