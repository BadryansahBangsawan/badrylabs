package com.badrylabs.hq.update

import android.content.Context
import android.content.Intent
import androidx.core.net.toUri
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import com.google.android.play.core.ktx.requestAppUpdateInfo
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class VersionState(
    /** `versionCode` of this build. */
    val installed: Int,
    /** The newest one the store offers this phone; `null` when the store was not asked or could not say. */
    val newest: Int? = null,
    /** hq answered 426: it no longer serves this build. */
    val refused: Boolean = false,
) {
    val mustUpdate get() = refused || (newest != null && newest > installed)
}

class VersionCheck(installed: Int, private val store: suspend () -> Int?) {
    private val current = MutableStateFlow(VersionState(installed))
    val state = current.asStateFlow()

    suspend fun check() {
        val newest = runCatching { store() }.getOrNull() ?: return
        current.update { it.copy(newest = newest) }
    }

    fun refusedByServer() = current.update { it.copy(refused = true) }
}

/** What Google Play offers. Fails for an install that did not come from Play. */
fun playNewest(context: Context, installed: Int): suspend () -> Int? = {
    val info = AppUpdateManagerFactory.create(context).requestAppUpdateInfo()
    if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE) info.availableVersionCode() else installed
}

/** The store's page of this app, where the update happens. */
fun storePage(packageName: String) =
    Intent(Intent.ACTION_VIEW, "https://play.google.com/store/apps/details?id=$packageName".toUri())
