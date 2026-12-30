package com.badrylabs.hq.control

import android.content.SharedPreferences
import androidx.core.content.edit
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.OpsAction
import kotlinx.serialization.Serializable

/** The announcement being written. It names nobody by itself. */
@Serializable
data class Draft(val title: String = "", val body: String = "", val sent: Sent? = null) {
    /** Sent without an answer: the same words go out under the same key again, so never twice. */
    @Serializable
    data class Sent(val key: String, val audience: OpsAction.Audience)
}

/** Kept until it is sent or the owner signs out, also when the app is closed meanwhile. */
class Drafts(private val store: SharedPreferences) {
    /** Words for one business are never offered to everybody. */
    private fun nameOf(business: String?) = business?.let { "business:$it" } ?: "all"

    fun read(business: String?): Draft =
        store.getString(nameOf(business), null)?.let { runCatching { HqJson.decodeFromString<Draft>(it) }.getOrNull() } ?: Draft()

    fun keep(business: String?, draft: Draft) = store.edit {
        if (draft.title.isEmpty() && draft.body.isEmpty()) remove(nameOf(business)) else putString(nameOf(business), HqJson.encodeToString(draft))
    }

    fun clear() = store.edit { clear() }
}
