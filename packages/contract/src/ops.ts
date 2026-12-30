/**
 * What CatatKerja and CatatSaldo answer under `/api/ops/v1`. No salary, amount, selfie, location
 * or wallet field may ever be added here.
 */
import { z } from 'zod'
import { count, day, instant, named, page, pageSize } from './common'

export const OpsHealth = named(
  'OpsHealth',
  z.object({ status: z.enum(['ok', 'degraded']), version: z.string(), time: instant }),
)
export type OpsHealth = z.infer<typeof OpsHealth>

export const OpsTotals = named(
  'OpsTotals',
  z.object({
    date: day,
    accounts: z.object({
      total: count,
      newToday: count,
      new7d: count,
      activeToday: count,
      active7d: count,
      neverSignedIn: count,
      disabled: count,
    }),
    /** `null` for an app without organizations (CatatSaldo). */
    organizations: z
      .object({ total: count, active7d: count, quiet14d: count, frozen: count })
      .nullable(),
  }),
)
export type OpsTotals = z.infer<typeof OpsTotals>

export const OpsAccountRole = named(
  'OpsAccountRole',
  z.enum(['owner', 'admin', 'employee', 'user']),
)

export const OpsAccount = named(
  'OpsAccount',
  z.object({
    id: z.string().min(1),
    name: z.string(),
    email: z.string().nullable(),
    role: OpsAccountRole,
    organizationId: z.string().nullable(),
    organizationName: z.string().nullable(),
    status: z.enum(['active', 'disabled']),
    createdAt: instant,
    lastSignInAt: instant.nullable(),
    devices: count,
  }),
)
export type OpsAccount = z.infer<typeof OpsAccount>

export const OpsAccountsQuery = z.object({
  q: z.string().max(100).optional(),
  filter: z.enum(['all', 'active', 'never', 'disabled']).default('all'),
  organizationId: z.string().optional(),
  page,
  pageSize,
})
export type OpsAccountsQuery = z.infer<typeof OpsAccountsQuery>

export const OpsAccountsPage = named(
  'OpsAccountsPage',
  z.object({
    items: z.array(OpsAccount),
    page: z.int().min(1),
    pageSize: z.int().min(1),
    /** Rows that match the search and filter. */
    total: count,
    counts: z.object({ all: count, active: count, never: count, disabled: count }),
  }),
)
export type OpsAccountsPage = z.infer<typeof OpsAccountsPage>

export const OpsOrganization = named(
  'OpsOrganization',
  z.object({
    id: z.string().min(1),
    name: z.string(),
    ownerName: z.string(),
    employees: count,
    branches: count,
    status: z.enum(['active', 'frozen']),
    createdAt: instant,
    lastActiveAt: instant.nullable(),
    /** Actions per day for the last 30 days, oldest first. */
    activity: z.array(count).max(30),
  }),
)
export type OpsOrganization = z.infer<typeof OpsOrganization>

export const OpsOrganizationsQuery = z.object({
  q: z.string().max(100).optional(),
  filter: z.enum(['all', 'active', 'quiet', 'frozen']).default('all'),
  page,
  pageSize,
})
export type OpsOrganizationsQuery = z.infer<typeof OpsOrganizationsQuery>

export const OpsOrganizationsPage = named(
  'OpsOrganizationsPage',
  z.object({
    items: z.array(OpsOrganization),
    page: z.int().min(1),
    pageSize: z.int().min(1),
    total: count,
    counts: z.object({ all: count, active: count, quiet: count, frozen: count }),
  }),
)
export type OpsOrganizationsPage = z.infer<typeof OpsOrganizationsPage>

export const OpsAudienceQuery = z.object({
  audience: z.enum(['all', 'owner', 'admin']),
  /** Counts only the people of this business. */
  organizationId: z.string().min(1).optional(),
})
export type OpsAudienceQuery = z.infer<typeof OpsAudienceQuery>

/** The number of people an announcement would reach now. */
export const OpsAudience = named('OpsAudience', z.object({ recipients: count }))
export type OpsAudience = z.infer<typeof OpsAudience>
