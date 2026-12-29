export const PERIODS = [7, 30, 90] as const
export type Period = (typeof PERIODS)[number]
export const DEFAULT_PERIOD: Period = 30

/** What the address holds on every screen. `app` stays as typed, so a wrong one can be named. */
export interface DashboardSearch {
  app?: string
  days?: Period
}

/** Drops everything that is not a filter, and the default period, so one view has one address. */
export function readSearch(raw: Record<string, unknown>): DashboardSearch {
  const days = PERIODS.find((period) => period === Number(raw.days))
  return {
    // Every key by name: the router fills a missing one from the raw address.
    app: typeof raw.app === 'string' && raw.app !== '' ? raw.app : undefined,
    days: days === DEFAULT_PERIOD ? undefined : days,
  }
}
