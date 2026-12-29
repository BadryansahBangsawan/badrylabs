package com.badrylabs.hq.lock

import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Whether the owner has to show a finger or a face before the app shows anything. It guards what is
 * on screen; the session itself is sealed by the Keystore.
 */
class Lock(private val store: SharedPreferences, private val biometrics: Biometrics) {
    private val on = MutableStateFlow(store.getString(KEY, null) == ON)
    private val closed = MutableStateFlow(on.value)

    /** The switch in Pengaturan. */
    val enabled = on.asStateFlow()

    /** The app opens closed, also after its process was gone. */
    val locked = closed.asStateFlow()

    /** The app has left the screen. */
    fun leave() {
        closed.value = on.value
    }

    fun open() {
        closed.value = false
    }

    fun set(enable: Boolean) {
        on.value = enable
        store.edit { putString(KEY, if (enable) ON else OFF) }
    }

    /**
     * After the password and the code. The lock starts switched on where the phone can do it, and an
     * owner who switched it off keeps it off. Where the finger is gone it can no longer be asked for.
     */
    fun signedIn() {
        open()
        if (store.getString(KEY, null) == OFF) return
        on.value = biometrics.available()
        store.edit { if (on.value) putString(KEY, ON) else remove(KEY) }
    }

    private companion object {
        const val KEY = "lock"
        const val ON = "on"
        const val OFF = "off"
    }
}
