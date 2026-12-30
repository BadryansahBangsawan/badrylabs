/**
 * The secrets of the second step, made and stored the way the sign-in library reads them. The
 * library can only replace the old secret at once; here the new one waits until it is proven.
 */
import { createOTP } from '@better-auth/utils/otp'
import { generateRandomString, symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto'

const TOTP = { digits: 6, period: 30 }

/** The library's encryption key: its secret. */
type Key = Parameters<typeof symmetricEncrypt>[0]['key']

export const seal = (key: Key, data: string) => symmetricEncrypt({ key, data })
export const open = (key: Key, data: string) => symmetricDecrypt({ key, data })

export const newSecret = () => generateRandomString(32)

export const totpUri = (secret: string, email: string) =>
  createOTP(secret, TOTP).url('badry.labs', email)

export const isCode = (secret: string, code: string) => createOTP(secret, TOTP).verify(code)

export const newRecoveryCodes = () =>
  Array.from({ length: 10 }, () => {
    const code = generateRandomString(10, 'a-z', '0-9', 'A-Z')
    return `${code.slice(0, 5)}-${code.slice(5)}`
  })

export const sealCodes = (key: Key, codes: string[]) => seal(key, JSON.stringify(codes))
export const openCodes = async (key: Key, data: string) =>
  JSON.parse(await open(key, data)) as string[]
