package com.badrylabs.hq.lock

import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import com.badrylabs.hq.R
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine

/** The finger or the face of the owner, as the phone checks it. */
interface Biometrics {
    /** Something is enrolled and can be used now. */
    fun available(): Boolean

    /** The phone knows faces and no fingers. */
    fun byFace(): Boolean

    suspend fun ask(activity: Activity): Outcome

    enum class Outcome { Opened, Failed, Cancelled, UseCode }
}

class PhoneBiometrics(private val context: Context) : Biometrics {
    override fun available(): Boolean {
        val manager = context.getSystemService(BiometricManager::class.java) ?: return false
        val answer = if (Build.VERSION.SDK_INT >= 30) {
            manager.canAuthenticate(BIOMETRIC_WEAK)
        } else {
            @Suppress("DEPRECATION")
            manager.canAuthenticate()
        }
        return answer == BiometricManager.BIOMETRIC_SUCCESS
    }

    override fun byFace(): Boolean = with(context.packageManager) {
        hasSystemFeature(PackageManager.FEATURE_FACE) && !hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
    }

    override suspend fun ask(activity: Activity): Biometrics.Outcome = suspendCancellableCoroutine { waiting ->
        fun answer(outcome: Biometrics.Outcome) {
            if (waiting.isActive) waiting.resume(outcome)
        }
        val cancel = CancellationSignal()
        waiting.invokeOnCancellation { cancel.cancel() }
        BiometricPrompt.Builder(activity)
            .setTitle(activity.getString(R.string.unlock_prompt))
            .setNegativeButton(activity.getString(R.string.use_authenticator), activity.mainExecutor) { _, _ ->
                answer(Biometrics.Outcome.UseCode)
            }
            .apply { if (Build.VERSION.SDK_INT >= 30) setAllowedAuthenticators(BIOMETRIC_WEAK) }
            .build()
            .authenticate(
                cancel,
                activity.mainExecutor,
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) =
                        answer(Biometrics.Outcome.Opened)

                    // One wrong finger is not the end: the system lets the owner try again.
                    override fun onAuthenticationError(code: Int, message: CharSequence?) = answer(
                        when (code) {
                            BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED,
                            BiometricPrompt.BIOMETRIC_ERROR_CANCELED,
                            -> Biometrics.Outcome.Cancelled
                            else -> Biometrics.Outcome.Failed
                        },
                    )
                },
            )
    }
}
