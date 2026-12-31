# 0003. The Android app comes from hq, not from a store

**Status:** accepted, 2026-12-31. Replaces internal testing in Google Play.

One person uses the app. The first install goes over a cable; after that the app has to bring its own next version.

| Option | Why or why not |
|---|---|
| Google Play, internal testing | updates by itself, but asks for an account, a listing, a data form and a review for one phone |
| GitHub Releases | the repository becomes private, and hq's token cannot read private ones |
| **hq, with the files in R2** | the app already talks to hq; one bucket, no new account, a release is one command |

Before it installs, the app checks the size and SHA-256 that hq named, the package, the version, and that the same key signed
it. Android checks the key again. Whoever can write to the bucket but does not hold the key cannot reach the phone.

**Consequences:**
- The key is irreplaceable: with another one the phone refuses the update, and the app has to be removed and installed again.
- The owner confirms what the phone asks: the permission once, and Play Protect's question while it does not know the app.
- Android does not install an older version. The way back from a bad release is a new one, built from the last good code.
- Since 30 September 2026 Android in Indonesia blocks apps of developers that Google has not verified. Installing with adb is
  exempt; whether the app may then update itself has to be proven on the owner's phone. If it may not, a free
  [limited distribution account](https://support.google.com/android-developer-console/answer/16561738) for up to 20 devices
  is the next step.
- Moving to a store later means removing the app and installing it again, unless the store gets this key.
