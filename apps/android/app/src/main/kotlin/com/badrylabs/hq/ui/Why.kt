package com.badrylabs.hq.ui

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import com.badrylabs.hq.R
import com.badrylabs.hq.api.ErrorCode
import com.badrylabs.hq.api.HqException

fun connected(context: Context): Boolean {
    val manager = context.getSystemService(ConnectivityManager::class.java)
    val network = manager.getNetworkCapabilities(manager.activeNetwork) ?: return false
    return network.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
}

/** The phone itself has no network, so the server cannot be blamed. */
@Composable
fun isOffline(error: HqException): Boolean = error is HqException.Unreachable && !connected(LocalContext.current)

/** Below 500 the server knows what is wrong and says it in plain words. */
@Composable
private fun said(error: HqException): String? = when {
    error !is HqException.Refused || error.code == null || error.status >= 500 -> null
    error.status == 429 -> LocalSay.current.tooOften(error.retryAfterSeconds)
    else -> error.message
}

/** What an app behind hq did not do: not set up yet, or not answering. */
@Composable
fun silenceOf(error: HqException?, app: String): String? {
    if (error !is HqException.Refused || error.code != ErrorCode.app_unavailable) return null
    // hq has one code for both and tells them apart in words only.
    val words = if ("disambungkan" in error.message.orEmpty()) R.string.app_not_connected else R.string.app_not_answering
    return stringResource(words, app)
}

/** Why there is nothing to show. */
@Composable
fun whyNothingCame(error: HqException): String =
    if (isOffline(error)) stringResource(R.string.you_are_offline) else said(error) ?: stringResource(R.string.no_answer)

/** Why a change did not happen, with what to do about it. */
@Composable
fun whyNotDone(error: HqException): String =
    if (isOffline(error)) stringResource(R.string.offline_try_again) else said(error) ?: stringResource(R.string.no_answer_try_again)

/** The refusal of one field of a form, or null when something else is wrong. */
@Composable
fun refusalOf(error: HqException?, field: String): String? =
    if (error is HqException.Refused && error.field == field) whyNotDone(error) else null

/** What is wrong with the attempt as a whole. */
@Composable
fun otherProblem(error: HqException?, vararg fields: String): String? = when {
    error == null -> null
    error is HqException.Refused && error.field in fields -> null
    else -> whyNotDone(error)
}
