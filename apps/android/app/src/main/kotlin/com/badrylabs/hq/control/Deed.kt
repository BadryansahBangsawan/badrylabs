package com.badrylabs.hq.control

import androidx.annotation.StringRes
import com.badrylabs.hq.R
import com.badrylabs.hq.api.OpsAccount
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.OpsRow
import kotlinx.serialization.Serializable

/**
 * Everything that can be done with a person or a business, and what is said about it. `web-actions.json`
 * of the tests holds what the web dashboard offers, and `DeedTest` compares the two.
 */
@Serializable
enum class Deed(
    /** On the row and on the button that does it. */
    @param:StringRes val label: Int,
    @param:StringRes val title: Int,
    @param:StringRes val text: Int,
    @param:StringRes val busy: Int,
    @param:StringRes val done: Int,
    val danger: Boolean = false,
    /** The name has to be typed first; hq checks it again. */
    @param:StringRes val typed: Int? = null,
    val action: (Ask.Do) -> OpsAction,
) {
    Limits(R.string.set_limits, R.string.set_limits_title, R.string.set_limits_text, R.string.saving_it, R.string.limits_set, action = { ask -> ask.limits!!.let { OpsAction.SetLimits(ask.id, it.employees, it.branches) } }),
    Freeze(R.string.freeze, R.string.freeze_title, R.string.freeze_text, R.string.freezing, R.string.frozen_now, true, R.string.type_business, { OpsAction.FreezeOrganization(it.id) }),
    Activate(R.string.activate, R.string.activate_title, R.string.activate_text, R.string.activating, R.string.activated, action = { OpsAction.ActivateOrganization(it.id) }),
    DeleteBusiness(R.string.delete_business, R.string.delete_business_title, R.string.delete_business_text, R.string.deleting_it, R.string.business_deleted, true, R.string.type_business, { OpsAction.DeleteOrganization(it.id) }),
    SignOut(R.string.sign_out_all, R.string.sign_out_title, R.string.sign_out_text, R.string.signing_out_all, R.string.signed_out_all, action = { OpsAction.SignOutAccount(it.id) }),
    ResetPassword(R.string.send_reset, R.string.send_reset_title, R.string.send_reset_text, R.string.sending, R.string.reset_sent, action = { OpsAction.SendPasswordReset(it.id) }),
    Enable(R.string.enable, R.string.enable_title, R.string.enable_text, R.string.activating, R.string.enabled, action = { OpsAction.EnableAccount(it.id) }),
    Disable(R.string.disable, R.string.disable_title, R.string.disable_text, R.string.disabling, R.string.disabled_now, true, R.string.type_name, { OpsAction.DisableAccount(it.id) }),
    DeleteAccount(R.string.delete_account, R.string.delete_account_title, R.string.delete_account_text, R.string.deleting_it, R.string.account_deleted, true, R.string.type_name, { OpsAction.DeleteAccount(it.id) }),
    ;

    /** CatatSaldo loses more with an account than the workplace does. */
    @StringRes
    fun textIn(app: OpsAppSlug): Int = if (this == DeleteAccount && app != WORKPLACE) R.string.delete_account_text_saldo else text

    val deletes get() = this == DeleteBusiness || this == DeleteAccount
}

/** Only what this app can do with this row, so no button is there to be refused. */
fun deedsOf(app: OpsAppSlug, row: OpsRow, limits: OpsOrganizationDetail.Limits? = null): List<Deed> = when (row) {
    is OpsOrganization -> listOfNotNull(Deed.Limits.takeIf { limits != null }, if (row.isStopped) Deed.Activate else Deed.Freeze, Deed.DeleteBusiness)
    is OpsAccount -> {
        val named = row.name.isNotBlank()
        val active = !row.isStopped
        val workplace = app == WORKPLACE
        // CatatKerja switches the membership of a business off, and deletes only who is in none.
        val member = row.organizationId != null
        listOfNotNull(
            Deed.SignOut.takeIf { active },
            Deed.ResetPassword.takeIf { active && workplace && !row.email.isNullOrEmpty() },
            Deed.Enable.takeIf { !active },
            Deed.Disable.takeIf { active && named && (member || !workplace) },
            Deed.DeleteAccount.takeIf { named && !(workplace && member) },
        )
    }
}

/** What the sheet asks. [nobody] stands for who has neither a name nor an address. */
fun askOf(app: OpsAppSlug, deed: Deed, row: OpsRow, nobody: String, limits: OpsOrganizationDetail.Limits? = null): Ask.Do = when (row) {
    is OpsOrganization -> Ask.Do(app, deed, row.id, row.name, employees = row.employees, branches = row.branches, limits = limits.takeIf { deed == Deed.Limits })
    is OpsAccount -> Ask.Do(app, deed, row.id, whoIs(row, nobody), email = row.email)
}

/** The name an action speaks of. */
fun whoIs(row: OpsRow, nobody: String): String = when (row) {
    is OpsOrganization -> row.name
    is OpsAccount -> row.name.trim().ifEmpty { row.email?.ifEmpty { null } ?: nobody }
}
