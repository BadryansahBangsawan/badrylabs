import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Cookie } from '@playwright/test'

/** Ignored by git. Holds a throwaway database and the way into it. */
export const E2E_DIR = join(import.meta.dirname, '../../.cloudflare/e2e-server')
export const OWNER_FILE = join(E2E_DIR, 'owner.json')
export const SESSION_FILE = join(E2E_DIR, 'session.json')

/** Invented, like everybody in these tests. */
export const OWNER = {
  name: 'Rina Contoh',
  email: 'rina@contoh.id',
  password: 'kata-sandi-khusus-e2e',
}

export const readOwner = () =>
  JSON.parse(readFileSync(OWNER_FILE, 'utf8')) as { totpUri: string; recoveryCodes: string[] }

/** The cookies of the session that sign-in.ts opened. */
export const readSession = () =>
  (JSON.parse(readFileSync(SESSION_FILE, 'utf8')) as { cookies: Cookie[] }).cookies
