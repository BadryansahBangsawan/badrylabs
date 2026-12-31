package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.clickable
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.Alert
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.nav.Destination

private fun iconOf(kind: Alert.Kind) = when (kind) {
    Alert.Kind.server_down -> Icons.ZapOff
    Alert.Kind.errors_up, Alert.Kind.job_failed -> Icons.ServerCrash
    Alert.Kind.quota -> Icons.HardDrive
    Alert.Kind.build_failed -> Icons.Hammer
    Alert.Kind.quiet_organizations -> Icons.Moon
    Alert.Kind.low_review -> Icons.Star
}

@Composable
private fun noteOf(alert: Alert, now: Long): String {
    val say = LocalSay.current
    val closed = alert.closedAt
    val fact = when {
        closed != null -> listOf(say.day(dayOf(millis(closed))), alert.detail.lowerFirst()).filter { it.isNotEmpty() }.joinToString()
        alert.detail.isNotEmpty() -> alert.detail
        alert.kind != Alert.Kind.quiet_organizations -> say.ago(alert.openedAt, now)
        else -> null
    }
    return listOfNotNull(alert.app?.title, fact).joinToString(" · ")
}

@Composable
private fun AlertRow(alert: Alert, first: Boolean, now: Long, onOpen: () -> Unit = {}) {
    val nav = LocalNav.current
    if (alert.closedAt != null) {
        ListRow(first) {
            RowIcon(Icons.CircleCheck, Look.Ok)
            RowText(alert.title, noteOf(alert, now))
        }
        return
    }
    ListRow(first, onClick = {
        onOpen()
        val app = alert.app
        when {
            alert.kind == Alert.Kind.quiet_organizations -> nav.go(Destination.Users)
            app == null -> nav.go(Destination.Overview)
            alert.kind == Alert.Kind.server_down -> nav.open(Destination.ServerDown(app, alert.id))
            else -> nav.open(Destination.App(app))
        }
    }) {
        RowIcon(iconOf(alert.kind), if (alert.level == Alert.Level.danger) Look.Danger else Look.Plain)
        RowText(alert.title, noteOf(alert, now))
        Chevron()
    }
}

/** `peringatan`: what is open now, then what is over. */
@Composable
fun AlertsPage(app: AppSlug?) {
    val say = LocalSay.current
    val screen = live(LocalHq.current.repository, Screens.alerts)
    val (stored, refreshing, error) = screen.now()
    Page(rememberPull(), refreshing, screen::again, ballFromTop = true) {
        if (stored == null) {
            if (refreshing || error == null) Loading(chart = false) else LoadFailed(whyNothingCame(error), screen::again)
            return@Page
        }
        val now = serverNow(stored.at, stored.at, 30_000)
        val open = stored.value.open.filter { app == null || it.app == app }
        val closed = stored.value.closed.filter { app == null || it.app == app }
        if (open.isNotEmpty()) {
            Hero(
                say.count(open.size.toLong()),
                stringResource(R.string.need_a_look),
                list = true,
                note = if (error != null) ({ Staleness(error, stored.at) }) else if (app != null) ({ Note(app.title) }) else null,
            )
            Column(Modifier.column().padding(top = if (Hq.wide) 32.dp else 18.dp)) {
                open.forEachIndexed { i, alert -> AlertRow(alert, i == 0, now) }
            }
        } else {
            if (error != null) Row(Modifier.column().padding(top = 20.dp)) { Staleness(error, stored.at) }
            // Nothing open is good news, not an empty screen.
            Message(
                if (app == null) stringResource(R.string.all_calm) else stringResource(R.string.app_calm, app.title),
                stringResource(R.string.nothing_to_see),
                { Tile(Icons.CircleCheck, Hq.colors.ok) },
                above = if (closed.isEmpty()) 204.dp else 64.dp,
            )
        }
        if (closed.isNotEmpty()) {
            Column(Modifier.column().padding(top = if (open.isEmpty()) 56.dp else 18.dp)) {
                Text(
                    stringResource(R.string.solved),
                    Modifier.padding(vertical = 9.dp).semantics { heading() },
                    Hq.colors.inkSecond,
                    style = Type.smallStrong,
                )
                closed.forEachIndexed { i, alert -> AlertRow(alert, i == 0, now) }
            }
        }
    }
}

/** The same open alerts under the bell, on a tablet. The title leads to the whole screen. */
@Composable
fun AlertsPopover(onClose: () -> Unit) {
    val say = LocalSay.current
    val nav = LocalNav.current
    val screen = live(LocalHq.current.repository, Screens.alerts)
    val (stored, refreshing, error) = screen.now()
    val open = stored?.value?.open.orEmpty()
    fun leave(to: Destination) {
        onClose()
        nav.open(to)
    }
    Column {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            val title = when {
                stored == null -> stringResource(R.string.alerts)
                open.isEmpty() -> stringResource(R.string.all_calm)
                else -> stringResource(R.string.count_need_a_look, say.count(open.size.toLong()))
            }
            Row(
                Modifier.weight(1f).clickable(onClickLabel = stringResource(R.string.see_all)) { leave(Destination.Alerts) }.heightIn(min = 44.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) { Text(title, Modifier.semantics { heading() }, style = Type.section) }
            RoundButton(Icons.Settings2, stringResource(R.string.adjust_alerts), back = Hq.colors.popover, front = Hq.colors.inkSecond) { leave(Destination.Settings) }
        }
        when {
            stored != null -> Column(Modifier.verticalScroll(rememberScrollState())) {
                val now = serverNow(stored.at, stored.at, 30_000)
                open.forEachIndexed { i, alert -> AlertRow(alert, i == 0, now, onClose) }
                if (open.isEmpty()) {
                    ListRow(true) {
                        RowIcon(Icons.CircleCheck, Look.Ok)
                        RowText(stringResource(R.string.nothing_to_see))
                    }
                }
            }
            refreshing || error == null -> BoneRows()
            else -> Again(stringResource(R.string.load_failed), onRetry = screen::again)
        }
    }
}

/** A part of a screen that could not be loaded, in one line. */
@Composable
fun Again(text: String, busy: Boolean = false, onRetry: () -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 72.dp),
    Arrangement.spacedBy(12.dp),
    Alignment.CenterVertically,
) {
    Text(text, Modifier.weight(1f), style = Type.body)
    Pill(stringResource(R.string.retry), kind = Kind.Quiet, small = true, busy = busy, onClick = onRetry)
}
