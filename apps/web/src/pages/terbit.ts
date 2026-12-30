import type { SiteApp } from '@badrylabs/contract'

/** The published products in the order of the site, without the hidden ones. */
export const terbit = (apps: SiteApp[]) =>
  apps.filter(({ status }) => status !== 'hidden').sort((a, b) => a.order - b.order)
