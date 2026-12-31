package com.badrylabs.hq.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import com.badrylabs.hq.R
import com.badrylabs.hq.api.HistoryItem

/**
 * How one action is drawn and said. [thing] stands for a target that is not known. [tried] is for an
 * app that did not answer: never said as done or failed.
 */
class Action(val icon: ImageVector, val done: Int, val failed: Int = done, val thing: Int? = null, val tried: Int? = null)

private val ACTIONS = mapOf(
    "organization.freeze" to Action(Icons.Snowflake, R.string.history_org_freeze, R.string.history_org_freeze_failed, R.string.history_business, tried = R.string.tried_freeze),
    "organization.activate" to Action(Icons.Store, R.string.history_org_activate, R.string.history_org_activate_failed, R.string.history_business, tried = R.string.tried_activate),
    "organization.delete" to Action(Icons.Trash2, R.string.history_delete, R.string.history_delete_failed, R.string.history_business, tried = R.string.tried_delete_business),
    "organization.setLimits" to Action(Icons.Settings2, R.string.history_org_limits, R.string.history_org_limits_failed, R.string.history_business, tried = R.string.tried_limits),
    "account.disable" to Action(Icons.UserX, R.string.history_disable, R.string.history_disable_failed, R.string.history_account, tried = R.string.tried_disable),
    "account.enable" to Action(Icons.User, R.string.history_org_activate, R.string.history_org_activate_failed, R.string.history_account, tried = R.string.tried_enable),
    "account.delete" to Action(Icons.Trash2, R.string.history_delete, R.string.history_delete_failed, R.string.history_account, tried = R.string.tried_delete_account),
    "account.signOut" to Action(Icons.LogOut, R.string.history_signed_out, R.string.history_signed_out_failed, tried = R.string.tried_sign_out),
    "account.sendPasswordReset" to Action(Icons.KeyRound, R.string.history_reset_link, R.string.history_reset_link_failed, tried = R.string.tried_reset),
    "announcement.send" to Action(Icons.Megaphone, R.string.history_announcement, R.string.history_announcement_failed, tried = R.string.tried_announcement),
    "settings.save" to Action(Icons.Settings2, R.string.history_settings, R.string.history_settings_failed),
    "story.delete" to Action(Icons.MessageCircle, R.string.history_story, R.string.history_story_failed),
    "security.password" to Action(Icons.Lock, R.string.history_password, R.string.history_password_failed),
    "security.authenticator.start" to Action(Icons.Smartphone, R.string.history_authenticator_start, R.string.history_authenticator_start_failed),
    "security.authenticator" to Action(Icons.Smartphone, R.string.history_authenticator, R.string.history_authenticator_failed),
    "security.recoveryCodes" to Action(Icons.LifeBuoy, R.string.history_codes, R.string.history_codes_failed),
    "security.reset" to Action(Icons.KeyRound, R.string.history_reset, R.string.history_reset_failed),
    "new_story" to Action(Icons.MessageCircle, R.string.history_new_story),
    "job_failed" to Action(Icons.ServerCrash, R.string.history_job),
    "down" to Action(Icons.ZapOff, R.string.history_down),
    "up" to Action(Icons.CircleCheck, R.string.history_up),
    "release" to Action(Icons.Rocket, R.string.history_release),
    "build_failed" to Action(Icons.Hammer, R.string.history_build),
    "review" to Action(Icons.Star, R.string.history_review),
)

fun actionOf(name: String): Action? = ACTIONS[name]

fun isTrouble(item: HistoryItem) =
    item.result == HistoryItem.Result.failed || item.action in setOf("down", "build_failed", "job_failed")

@Composable
fun sentenceOf(item: HistoryItem): String {
    item.label?.let { return it }
    if (item.result == HistoryItem.Result.pending) {
        return stringResource(R.string.history_unknown, actionOf(item.action)?.tried?.let { stringResource(it) } ?: item.action)
    }
    val failed = item.result == HistoryItem.Result.failed
    val target = item.target
    // An action this version does not know yet is still worth a line.
    val action = actionOf(item.action) ?: return listOfNotNull(item.action, target).joinToString(" ")
    val words = if (failed) action.failed else action.done
    return when {
        action.thing != null -> stringResource(words, target ?: stringResource(action.thing))
        target == null -> stringResource(words)
        item.action == "account.sendPasswordReset" -> stringResource(R.string.history_reset_link_to, stringResource(words), target)
        item.action == "account.signOut" -> stringResource(if (failed) R.string.history_signed_out_of_failed else R.string.history_signed_out_of, target)
        else -> stringResource(words)
    }
}
