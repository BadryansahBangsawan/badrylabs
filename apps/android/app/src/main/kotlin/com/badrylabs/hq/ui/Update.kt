package com.badrylabs.hq.ui

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.badrylabs.hq.BuildConfig
import com.badrylabs.hq.R
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.update.Step
import com.badrylabs.hq.update.Trouble
import com.badrylabs.hq.update.UpdateState
import com.badrylabs.hq.update.of
import kotlinx.coroutines.launch

/** The next version: what is new, and the way to it. */
@Composable
fun UpdatePage() {
    val updates = LocalHq.current.updates
    val state by updates.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    Page(rememberPull(), state.checking, { scope.launch { updates.check() } }, ballFromTop = true) {
        val next = state.next
        if (next == null) {
            Message(stringResource(R.string.update_none), checkedNote(state), { BrandMark(72.dp, tile = true) }, above = 96.dp) {
                Pill(stringResource(R.string.update_check), kind = Kind.Quiet, icon = Icons.RefreshCw, busy = state.checking) { scope.launch { updates.check() } }
            }
            return@Page
        }
        val say = LocalSay.current
        val facts = stringResource(R.string.update_facts, say.bytes(next.size), say.fullDay(next.publishedAt))
        Message(stringResource(R.string.version, next.versionName), facts, { BrandMark(72.dp, tile = true) }, above = 48.dp) { Install(state) }
        WhatIsNew(state)
    }
}

/** hq no longer serves this version, so there is nothing else to do here. */
@Composable
fun MustUpdate() {
    val updates = LocalHq.current.updates
    val state by updates.state.collectAsStateWithLifecycle()
    // A refused call says that a newer version is needed, but not which.
    LaunchedEffect(updates) { if (updates.state.value.next == null) updates.check() }
    Column(
        Modifier.fillMaxSize().background(Hq.colors.page).safeDrawingPadding().verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Message(stringResource(R.string.must_update), stringResource(R.string.must_update_text), { BrandMark(72.dp, tile = true) }) { Install(state) }
        WhatIsNew(state)
    }
}

@Composable
private fun WhatIsNew(state: UpdateState) {
    val notes = state.next?.notes?.of(LocalContext.current) ?: return
    Section(stringResource(R.string.update_new), Modifier.column().widthIn(max = 480.dp).padding(top = 34.dp, bottom = 24.dp)) {
        notes.forEachIndexed { i, note ->
            ListRow(i == 0, height = 56.dp) {
                Icon(Icons.Check, null, Modifier.size(20.dp), Hq.colors.ok)
                Text(note, Modifier.weight(1f), style = Type.body)
            }
        }
    }
}

/** The one button, which says where the update stands, and what stands in its way. */
@Composable
private fun Install(state: UpdateState) {
    val updates = LocalHq.current.updates
    val context = LocalContext.current
    val step = state.step
    val trouble = (step as? Step.Failed)?.trouble
    // Back from the settings of the phone with a yes: go on without another tap.
    LifecycleResumeEffect(trouble) {
        if (trouble == Trouble.NotAllowed) updates.startIfAllowed()
        onPauseOrDispose {}
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        when {
            step is Step.Loading -> {
                val share = state.next?.let { (step.done.toFloat() / it.size).coerceIn(0f, 1f) } ?: 0f
                Pill(stringResource(R.string.update_loading, LocalSay.current.percent(share.toDouble())), icon = Icons.Download, busy = true) {}
                Progress(share)
            }
            step is Step.Installing -> {
                Pill(stringResource(R.string.update_installing), icon = Icons.Download, busy = true) {}
                Beside(stringResource(R.string.update_closes))
            }
            step is Step.Asking -> Pill(stringResource(R.string.update_go_on), icon = Icons.Download) { runCatching { context.startActivity(step.question) } }
            trouble == Trouble.NotAllowed -> {
                Pill(stringResource(R.string.update_allow), icon = Icons.Settings2) {
                    runCatching { context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, "package:${context.packageName}".toUri())) }
                }
                Beside(stringResource(R.string.update_allow_text))
            }
            else -> {
                Pill(stringResource(if (trouble == null) R.string.update_install else R.string.retry), icon = if (trouble == null) Icons.Download else Icons.RefreshCw, onClick = updates::start)
                if (step is Step.Failed) Problem(whyNotUpdated(step), Modifier.widthIn(max = 330.dp))
            }
        }
    }
}

@Composable
private fun Beside(text: String) = Text(
    text,
    Modifier.padding(top = 12.dp).widthIn(max = 310.dp).semantics { liveRegion = LiveRegionMode.Polite },
    Hq.colors.inkSecond, textAlign = TextAlign.Center, style = Type.second,
)

@Composable
private fun Progress(share: Float) = Box(
    Modifier.padding(top = 16.dp).widthIn(max = 280.dp).fillMaxWidth().height(8.dp).clip(CircleShape).background(Hq.colors.soft)
        .semantics { progressBarRangeInfo = ProgressBarRangeInfo(share, 0f..1f) },
) {
    if (share > 0) Box(Modifier.widthIn(min = 8.dp).fillMaxWidth(share).fillMaxHeight().background(Hq.colors.ink, CircleShape))
}

@Composable
private fun whyNotUpdated(failed: Step.Failed): String = failed.error?.let { whyNotDone(it) } ?: stringResource(
    when (failed.trouble) {
        Trouble.NothingNew -> R.string.update_nothing_new
        Trouble.NoRoom -> R.string.update_no_room
        Trouble.Damaged -> R.string.update_damaged
        Trouble.Declined -> R.string.update_declined
        Trouble.Blocked -> R.string.update_blocked
        Trouble.NotAllowed -> R.string.update_allow_text
        Trouble.NoAnswer, Trouble.Failed -> R.string.update_failed
    },
)

@Composable
private fun checkedNote(state: UpdateState): String {
    val error = state.checkError
    val at = state.checkedAt
    return when {
        state.checking -> stringResource(R.string.update_checking)
        error != null -> whyNothingCame(error)
        at != null -> stringResource(R.string.update_checked, BuildConfig.VERSION_NAME, LocalSay.current.since(at, System.currentTimeMillis()))
        else -> stringResource(R.string.version, BuildConfig.VERSION_NAME)
    }
}

/** On the first page while a newer version waits. */
@Composable
fun UpdateOffer() {
    val state by LocalHq.current.updates.state.collectAsStateWithLifecycle()
    val next = state.next ?: return
    val nav = LocalNav.current
    Row(
        Modifier.padding(top = 14.dp).padding(horizontal = 20.dp).clip(CircleShape).clickable(role = Role.Button) { nav.open(Destination.Update) }
            .background(Hq.colors.soft).heightIn(min = 48.dp).padding(horizontal = 18.dp, vertical = 8.dp),
        Arrangement.spacedBy(10.dp),
        Alignment.CenterVertically,
    ) {
        Icon(Icons.Download, null, Modifier.size(18.dp))
        Text(stringResource(R.string.update_there, next.versionName), Modifier.weight(1f, fill = false), style = Type.strong)
        Chevron()
    }
}

/** The version of the app in the settings, and the way to the next one. */
@Composable
fun VersionSection() {
    val state by LocalHq.current.updates.state.collectAsStateWithLifecycle()
    val nav = LocalNav.current
    val next = state.next
    Section(stringResource(R.string.this_app)) {
        ListRow(true, height = 67.dp, onClick = { nav.open(Destination.Update) }) {
            RowIcon(if (next == null) Icons.CircleCheck else Icons.Download)
            RowText(
                stringResource(R.string.version, BuildConfig.VERSION_NAME),
                when {
                    next != null -> stringResource(R.string.update_there, next.versionName)
                    state.checkedAt != null -> stringResource(R.string.update_none)
                    else -> stringResource(R.string.update_look)
                },
            )
            Chevron()
        }
    }
}
