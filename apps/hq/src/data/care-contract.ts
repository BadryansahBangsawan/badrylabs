/** Proposed calls of the security dialogs. */
/** Proposed: `POST /api/v1/security/password`. Signs out every other device. */
export interface PasswordChange {
  currentPassword: string
  newPassword: string
}

/** Proposed: `POST /api/v1/security/authenticator` and `POST /api/v1/security/recovery-codes`. */
export interface PasswordCheck {
  password: string
}

/** The old authenticator must keep working until `POST /api/v1/security/authenticator/verify`. */
export interface AuthenticatorSetup {
  totpUri: string
}

export interface AuthenticatorCheck {
  totp: string
}

export interface RecoveryCodes {
  recoveryCodes: string[]
}
