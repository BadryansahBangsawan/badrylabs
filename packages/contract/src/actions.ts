import { z } from 'zod'
import { count, named } from './common'

const onAccount = <T extends string>(action: T) =>
  z.object({ action: z.literal(action), accountId: z.string().min(1) })
const onOrganization = <T extends string>(action: T) =>
  z.object({ action: z.literal(action), organizationId: z.string().min(1) })

/** The most active employees, or branches, a business may have. */
export const BUSINESS_LIMIT_MAX = 100_000
const limit = z.int().min(1).max(BUSINESS_LIMIT_MAX)

const announcement = z.object({
  action: z.literal('announcement.send'),
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(500),
  audience: z.enum(['all', 'owner', 'admin']),
  /** Only the people of this business. Without it everybody of the audience. */
  organizationId: z.string().min(1).optional(),
})

/** What hq sends to an app. The `Idempotency-Key` header travels with it. */
export const OpsAction = named(
  'OpsAction',
  z.discriminatedUnion('action', [
    onOrganization('organization.freeze'),
    onOrganization('organization.activate'),
    onOrganization('organization.delete'),
    onOrganization('organization.setLimits').extend({ employeeLimit: limit, branchLimit: limit }),
    onAccount('account.signOut'),
    onAccount('account.sendPasswordReset'),
    onAccount('account.disable'),
    onAccount('account.enable'),
    onAccount('account.delete'),
    announcement,
  ]),
)
export type OpsAction = z.infer<typeof OpsAction>

export const OpsActionResult = named(
  'OpsActionResult',
  z.object({
    ok: z.literal(true),
    /** People an announcement reached, otherwise `null`. */
    recipients: count.nullable(),
  }),
)
export type OpsActionResult = z.infer<typeof OpsActionResult>

/** What the owner sends to hq: the action plus the fresh code and, when destructive, the typed name. */
export const ActionRequest = named(
  'ActionRequest',
  z.object({
    action: OpsAction,
    totp: z.string().regex(/^\d{6}$/),
    confirmName: z.string().optional(),
  }),
)
export type ActionRequest = z.infer<typeof ActionRequest>
