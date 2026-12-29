package com.badrylabs.hq.push

import android.content.SharedPreferences
import androidx.core.content.edit
import com.badrylabs.hq.api.AppSlug

/** Apps whose notices make no sound for an hour. Only this phone knows; hq has no such thing. */
class Mutes(private val store: SharedPreferences, private val now: () -> Long = System::currentTimeMillis) {
    /** Starts a new hour and returns its end. */
    fun mute(app: AppSlug): Long = (now() + HOUR_MS).also { end -> store.edit { putLong(app.name, end) } }

    /** When it ends, or `null` when notices about [app] are heard. */
    fun until(app: AppSlug?): Long? {
        val end = store.getLong(app?.name ?: return null, 0)
        // More than an hour away means that the clock was set back.
        return end.takeIf { it - now() in 1..HOUR_MS }
    }

    fun forget() = store.edit { clear() }

    private companion object {
        const val HOUR_MS = 60 * 60 * 1000L
    }
}
