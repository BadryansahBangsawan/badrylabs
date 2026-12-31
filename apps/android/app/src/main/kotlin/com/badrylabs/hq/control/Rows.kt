package com.badrylabs.hq.control

import androidx.annotation.StringRes
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OpsAccount
import com.badrylabs.hq.api.OpsAccountsPage
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.OpsOrganizationsPage
import com.badrylabs.hq.api.OpsRow
import kotlinx.serialization.Serializable

/** The two lists of `pengguna`. */
@Serializable
enum class Shelf { People, Businesses }

/**
 * The chips above a list. [counted] stands behind the number of rows it leaves. One that comes
 * [fromApp] has no number of its own in the list, so it only shows while it is on.
 */
enum class Filter(val wire: String, @param:StringRes val label: Int, @param:StringRes val counted: Int?, @param:StringRes val short: Int = label, val fromApp: Boolean = false) {
    All("all", R.string.all, null),
    Active("active", R.string.active, R.string.counted_active),
    Never("never", R.string.filter_never, R.string.counted_never),
    Disabled("disabled", R.string.filter_disabled, R.string.counted_disabled),
    Quiet("quiet", R.string.filter_quiet, R.string.counted_quiet),
    Frozen("frozen", R.string.filter_frozen, R.string.counted_frozen, R.string.filter_frozen_short),
    Setup("setup", R.string.look_setup, R.string.counted_setup, fromApp = true),
    Unused("unused", R.string.look_unused, R.string.counted_unused, fromApp = true),
    Stopped("stopped", R.string.look_stopped, R.string.counted_stopped, fromApp = true),
    ;

    companion object {
        /** A phone has no room for all of them: `Belum masuk` is the one to scroll to there. */
        fun of(shelf: Shelf, wide: Boolean) = when {
            shelf == Shelf.Businesses -> listOf(All, Active, Quiet, Frozen)
            wide -> listOf(All, Active, Never, Disabled)
            else -> listOf(All, Active, Disabled, Never)
        }
    }
}

const val SEARCH_MAX = 100

/** What a list is asked for. */
data class Question(val filter: Filter = Filter.All, val text: String = "")

/** One answer: people or businesses. */
class RowsPage(val items: List<OpsRow>, val page: Int, val pageSize: Int, val total: Long, val counts: Map<Filter, Long>) {
    val hasMore get() = page.toLong() * pageSize < total
}

internal fun OpsAccountsPage.rows() = RowsPage(
    items, page, pageSize, total,
    mapOf(Filter.All to counts.all, Filter.Active to counts.active, Filter.Never to counts.never, Filter.Disabled to counts.disabled),
)

internal fun OpsOrganizationsPage.rows() = RowsPage(
    items, page, pageSize, total,
    mapOf(Filter.All to counts.all, Filter.Active to counts.active, Filter.Quiet to counts.quiet, Filter.Frozen to counts.frozen),
)

val OpsRow.isStopped
    get() = when (this) {
        is OpsAccount -> status == OpsAccount.Status.disabled
        is OpsOrganization -> status == OpsOrganization.Status.frozen
    }

val OpsAppSlug.slug get() = AppSlug.valueOf(name)

/** The only app with businesses and with an inbox. */
val WORKPLACE = OpsAppSlug.catatkerja

/** Whose people can be shown, or null for an app without accounts. */
fun opsApp(app: AppSlug): OpsAppSlug? = OpsAppSlug.entries.find { it.name == app.name }

/** Where the rows come from. No [app] means all of them. */
fun sourcesOf(app: OpsAppSlug?, shelf: Shelf, business: String?): List<OpsAppSlug> = when {
    shelf == Shelf.Businesses || business != null -> listOf(WORKPLACE)
    app != null -> listOf(app)
    else -> OpsAppSlug.entries
}

/** The part of the details that a list has too. */
fun OpsOrganizationDetail.row() = OpsOrganization(id, name, ownerName, employees, branches, OpsOrganization.Status.valueOf(status.name), createdAt, lastActiveAt, activity)

/** What an answered action made of a row; `null` when the row is gone. */
fun OpsRow.after(action: OpsAction): OpsRow? {
    val target = when (action) {
        is OpsAction.FreezeOrganization -> action.organizationId
        is OpsAction.ActivateOrganization -> action.organizationId
        is OpsAction.DeleteOrganization -> action.organizationId
        is OpsAction.SetLimits -> action.organizationId
        is OpsAction.SignOutAccount -> action.accountId
        is OpsAction.SendPasswordReset -> action.accountId
        is OpsAction.DisableAccount -> action.accountId
        is OpsAction.EnableAccount -> action.accountId
        is OpsAction.DeleteAccount -> action.accountId
        is OpsAction.SendAnnouncement -> null
    }
    if (target != id) return this
    return when (this) {
        is OpsOrganization -> when (action) {
            is OpsAction.DeleteOrganization -> null
            is OpsAction.FreezeOrganization -> copy(status = OpsOrganization.Status.frozen)
            is OpsAction.ActivateOrganization -> copy(status = OpsOrganization.Status.active)
            else -> this
        }
        is OpsAccount -> when (action) {
            is OpsAction.DeleteAccount -> null
            is OpsAction.DisableAccount -> copy(status = OpsAccount.Status.disabled, devices = 0)
            is OpsAction.EnableAccount -> copy(status = OpsAccount.Status.active)
            is OpsAction.SignOutAccount -> copy(devices = 0)
            else -> this
        }
    }
}
