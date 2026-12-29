package com.badrylabs.hq.push

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import com.badrylabs.hq.api.DeviceRegistration
import com.badrylabs.hq.api.DeviceRemoval
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

/** The push address of this install. */
interface PushTokens {
    /** `null` when push is not set up in this build or Google cannot be asked. */
    suspend fun current(): String?

    /** Makes the address useless, so nothing more arrives. */
    suspend fun discard()
}

class FirebasePushTokens(private val context: Context) : PushTokens {
    // Without `google-services.json` there is no Firebase app, and asking for messaging throws.
    private val messaging get() = if (FirebaseApp.getApps(context).isEmpty()) null else FirebaseMessaging.getInstance()

    override suspend fun current(): String? = attempt { messaging?.token?.await() }

    override suspend fun discard() {
        attempt { messaging?.deleteToken()?.await() }
    }

    private suspend fun <T> attempt(block: suspend () -> T?): T? =
        withTimeoutOrNull(5_000) { runCatching { block() }.getOrNull() }
}

/** Tells hq where to push, once per address and app version. */
class PushRegistration(
    private val api: HqApi,
    private val tokens: PushTokens,
    private val store: SharedPreferences,
    private val deviceName: String,
    private val appVersion: String,
) {
    suspend fun register(token: String? = null) {
        val address = token ?: tokens.current() ?: return
        if (store.getString(ADDRESS, null) == address && store.getString(VERSION, null) == appVersion) return
        try {
            api.addDevice(DeviceRegistration(address, deviceName.take(80), appVersion))
            store.edit {
                putString(ADDRESS, address)
                putString(VERSION, appVersion)
            }
        } catch (_: HqException) {
            // Not stored, so the next refresh tries again.
        }
    }

    /** At sign-out, while the session still works. */
    suspend fun unregister() {
        val address = store.getString(ADDRESS, null) ?: return
        try {
            api.removeDevice(DeviceRemoval(address))
        } catch (_: HqException) {
            // [forget] discards the address, which silences it all the same.
        }
    }

    /** When a session ends, however it ends. Makes no call to hq. */
    suspend fun forget() {
        if (!store.contains(ADDRESS)) return
        store.edit { clear() }
        tokens.discard()
    }

    private companion object {
        const val ADDRESS = "address"
        const val VERSION = "version"
    }
}
