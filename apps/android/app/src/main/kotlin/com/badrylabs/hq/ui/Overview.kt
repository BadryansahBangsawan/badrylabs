package com.badrylabs.hq.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.Overview
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.control.Shelf
import com.badrylabs.hq.control.opsApp
import com.badrylabs.hq.data.Screens
import kotlinx.coroutines.delay

/**
 * The time on the server's clock: when the answer was [made], plus how long the phone has had it.
 * A wrong clock on the phone then changes nothing.
 */
@Composable
fun serverNow(made: Long, receivedAt: Long, everyMs: Long): Long {
    fun passed() = made + (System.currentTimeMillis() - receivedAt).coerceAtLeast(0)
    var now by remember(made, receivedAt) { mutableLongStateOf(passed()) }
    LaunchedEffect(made, receivedAt, everyMs) {
        while (true) {
            now = passed()
            delay(everyMs)
        }
    }
    return now
}

/** Asked beside the first read, so the page does not wait for the app behind it or for GitHub. */
@Composable
private fun detailsOf(app: AppSlug): Details {
    val screen = live(LocalHq.current.repository, Screens.details(app))
    return Details(screen.now(), screen::again)
}

/** `aktivitas` for all apps, `satu-app` for one: the same frame. The details of an app come beside it. */
@Composable
fun OverviewPage(app: AppSlug?) {
    val screen = live(LocalHq.current.repository, Screens.overview(app, LocalNav.current.days))
    val (stored, refreshing, error) = screen.now()
    val details = app?.let { detailsOf(it) }
    val again = {
        screen.again()
        details?.again?.invoke()
        Unit
    }
    val pull = rememberPull()
    Page(pull, refreshing, again, ballFromTop = stored == null) {
        if (stored == null) {
            if (refreshing || error == null) Loading(chart = true) else LoadFailed(whyNothingCame(error), again)
            return@Page
        }
        val overview = stored.value
        val row = overview.apps.find { it.slug == app }
        val repo = details?.data?.repo
        if (row != null && (row.status == OverviewApp.Status.unreleased || (repo != null && !repo.isReleased))) {
            NotReleased(row.slug)
            DetailGrid(listOfNotNull(siteCell(details?.data)))
            return@Page
        }
        val detail = overview.detail
        if (row != null && detail != null && details != null && row.slug in REPO_APPS) {
            RepoPage(overview, row, detail, details, stored.at, error, pull)
            return@Page
        }
        val line = remember(overview) { if (app == null) lineOf(overview.line, overview.days, millis(overview.generatedAt)) else overview.line }
        val events = remember(overview) { overview.events.map { it.onLine() } }
        if (app == null) UpdateOffer()
        Headline(overview, stored.at, error)
        Timeline(line, events, stringResource(R.string.people_per_day), quiet = error != null, pull, Hq.colors.of(app))
        if (row != null && detail != null && details != null) AppDetail(overview, row, detail, details, stored.at, stale = error != null) else AppRows(overview, stored.at)
    }
}

@Composable
fun Headline(overview: Overview, receivedAt: Long, stale: HqException?) {
    val say = LocalSay.current
    val wide = Hq.wide
    val active = overview.headline.activeThisWeek
    val row = overview.apps.find { it.slug == overview.app }
    val side: (@Composable () -> Unit)? = row?.let { { AppSide(overview, it) } }
    val old: (@Composable () -> Unit)? = stale?.let { { Staleness(it, millis(overview.generatedAt)) } }

    // Old data cannot say that something is down now.
    val down = if (stale != null) null else {
        overview.apps.filter { it.status == OverviewApp.Status.down && (overview.app == null || overview.app == it.slug) }
            .minByOrNull { downSince(overview, it) }
    }
    if (down != null) {
        Outage(down, overview, receivedAt, side)
        return
    }
    if (row != null && active == null) {
        val facts = storeFacts(row)
        val (value, label) = facts.firstOrNull() ?: ("–" to stringResource(R.string.no_user_number))
        val rest = facts.drop(1).joinToString(" · ") { "${it.first} ${it.second}" }
        Hero(value, label, side = side, note = old ?: if (rest.isEmpty()) null else ({ Note(rest) }))
        return
    }
    val total = overview.headline.accountsTotal
    val label = if (overview.app != null && total != null) {
        stringResource(if (wide) R.string.of_people_long else R.string.of_people, say.count(total))
    } else {
        stringResource(if (wide) R.string.people_this_week_long else R.string.people_this_week)
    }
    Hero(say.count(active ?: 0), label, side = side, note = old ?: { Change(overview.headline.deltaFromLastWeek) })
}

/** What is known about an app without accounts, the most telling first. */
@Composable
private fun storeFacts(app: OverviewApp): List<Pair<String, String>> {
    val say = LocalSay.current
    return listOfNotNull(
        app.stars?.let { say.count(it) to stringResource(R.string.github_stars) },
        app.downloads?.let { say.count(it) to stringResource(R.string.downloads_word) },
        app.rating?.let { say.decimal(it) to stringResource(R.string.of_five_on_play) },
    )
}

@Composable
private fun Outage(app: OverviewApp, overview: Overview, receivedAt: Long, side: (@Composable () -> Unit)?) {
    val say = LocalSay.current
    val wide = Hq.wide
    val since = millis(downSince(overview, app))
    val now = serverNow(millis(overview.generatedAt), receivedAt, if (wide) 1_000 else 15_000)
    val span = Span.of(now - since)
    val label = if (wide) stringResource(R.string.down_long_app, say.unit(span), app.name) else stringResource(R.string.down_short, say.unit(span))
    Hero(say.count(span.value), label, danger = true, side = side) {
        if (!wide) {
            Note(stringResource(R.string.down_since_app, app.name, say.clock(since)))
            return@Hero
        }
        val told = app.alertedAt?.let { stringResource(R.string.telegram_sent, say.clock(millis(it))) } ?: stringResource(R.string.down_since, say.clock(since))
        val next = app.checkedAt?.let { millis(it) + CHECK_INTERVAL_MS - now } ?: 0
        val wait = when {
            next <= 0 -> stringResource(R.string.check_running)
            next < 60_000 -> stringResource(R.string.check_again_seconds, (next + 999) / 1000)
            else -> stringResource(R.string.check_again_minutes, (next + 59_999) / 60_000)
        }
        Note("$told · $wait")
    }
}

class State(val name: Int, val icon: ImageVector, val color: Color)

@Composable
fun stateOf(status: OverviewApp.Status): State = when (status) {
    OverviewApp.Status.up -> State(R.string.state_up, Icons.CircleCheck, Hq.colors.ok)
    OverviewApp.Status.down -> State(R.string.state_down, Icons.ZapOff, Hq.colors.danger)
    OverviewApp.Status.unknown -> State(R.string.state_unknown, Icons.Clock, Hq.colors.inkSecond)
    OverviewApp.Status.unreleased -> State(R.string.state_unreleased, Icons.Clock, Hq.colors.inkSecond)
}

/** State, version and the way to the businesses or people of the app, or to its place on GitHub. */
@Composable
fun AppSide(overview: Overview, app: OverviewApp, repo: String? = null) {
    val state = stateOf(app.status)
    // An app without a server does not run anywhere.
    val name = if (app.slug in REPO_APPS && app.status == OverviewApp.Status.up) R.string.state_released else state.name
    Note(listOfNotNull(stringResource(name), app.version).joinToString(" · "), state.icon, state.color)
    val nav = LocalNav.current
    val web = LocalUriHandler.current
    val say = LocalSay.current
    val businesses = overview.detail?.organizationsTotal
    val people = overview.headline.accountsTotal
    if (businesses != null) {
        Pill(stringResource(R.string.businesses, say.count(businesses)), icon = Icons.Store, small = true) { nav.list(app.slug, Shelf.Businesses) }
    } else if (opsApp(app.slug) != null && people != null) {
        Pill(stringResource(R.string.people_total, say.count(people)), icon = Icons.Users, small = true) { nav.list(app.slug, Shelf.People) }
    }
    if (repo != null) Pill("GitHub", icon = Icons.Github, small = true) { runCatching { web.openUri(repo) } }
}

/** Every app with its state, its month and its number. A row opens the app. */
@Composable
private fun AppRows(overview: Overview, receivedAt: Long) {
    val now = serverNow(millis(overview.generatedAt), receivedAt, 30_000)
    Column(Modifier.column().padding(top = 22.dp)) {
        for (app in overview.apps) AppRow(app, overview, now)
        if (overview.sourcesOff.isNotEmpty()) {
            Quiet(stringResource(R.string.no_key, sources(overview.sourcesOff)), Modifier.padding(top = 20.dp))
        }
    }
}

@Composable
private fun sources(off: List<Overview.Source>): String {
    val names = off.map(::nameOf)
    return if (names.size == 2) stringResource(R.string.and, names[0], names[1]) else names.joinToString()
}

fun nameOf(source: Overview.Source) = when (source) {
    Overview.Source.cloudflare -> "Cloudflare"
    Overview.Source.github -> "GitHub"
    Overview.Source.play -> "Play"
}

@Composable
private fun AppRow(app: OverviewApp, overview: Overview, now: Long) {
    val say = LocalSay.current
    val nav = LocalNav.current
    val wide = Hq.wide
    val large = largeText
    Row(
        Modifier.clip(RoundedCornerShape(14.dp)).clickable(role = Role.Button) { nav.app = app.slug }
            .heightIn(min = if (wide) 84.dp else 74.dp).padding(vertical = 8.dp),
        Arrangement.spacedBy(if (wide) 20.dp else 14.dp),
        Alignment.CenterVertically,
    ) {
        if (wide) AppLogo(app.slug, 52.dp, 15.dp) else AppLogo(app.slug, 46.dp, 13.dp)
        Column(if (Hq.widest) Modifier.width(190.dp) else Modifier.weight(1f)) {
            val style = if (wide) Type.big.copy(fontSize = Type.big.fontSize * 0.95f) else Type.base
            Text(app.name, style = style, maxLines = if (large) 2 else 1, overflow = TextOverflow.Ellipsis)
            AppState(app, overview, now)
        }
        if (!large || wide) Bars(app, overview)
        if (Hq.widest) Row(Modifier.weight(1f), Arrangement.spacedBy(26.dp, Alignment.End), Alignment.CenterVertically) { Facts(app) }
        val none = stringResource(R.string.no_user_number)
        val people = app.activeThisWeek
        val spoken = if (people == null) none else stringResource(R.string.active_this_week, say.short(people))
        Text(
            people?.let(say::short) ?: "–",
            Modifier.widthIn(min = if (wide) 56.dp else 35.dp).semantics { contentDescription = spoken },
            if (people == null) Hq.colors.inkSecond else Color.Unspecified,
            style = if (wide) Type.figure.copy(fontSize = Type.figure.fontSize * 1.25f, lineHeight = Type.figure.lineHeight * 1.25f) else Type.figure,
            textAlign = androidx.compose.ui.text.style.TextAlign.End,
            maxLines = 1,
        )
    }
}

@Composable
private fun AppState(app: OverviewApp, overview: Overview, now: Long) {
    val wide = Hq.wide
    val down = app.status == OverviewApp.Status.down
    val state = stateOf(app.status)
    val text = when {
        down -> stringResource(R.string.down_for, LocalSay.current.span(Span.of(now - millis(downSince(overview, app)))))
        // An app without a server is not "running": the released version is the fact.
        app.status == OverviewApp.Status.up && app.activeThisWeek == null && app.version != null -> app.version
        else -> stringResource(state.name)
    }
    Row(Modifier.padding(top = 3.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        if (wide) Icon(state.icon, null, Modifier.size(15.dp), state.color)
        Text(
            text,
            color = if (down) Hq.colors.danger else Hq.colors.inkSecond,
            style = if (wide) (if (down) Type.smallStrong else Type.small) else if (down) Type.secondStrong else Type.second,
            maxLines = if (largeText) 3 else 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun Facts(app: OverviewApp) {
    val say = LocalSay.current
    app.crashRate?.let { Fact(Icons.Bug, R.string.fact_crash, say.percent(it)) }
    // A server that is down has no answer time, and that is worth showing.
    val response = app.responseMs?.let { "${say.count(it)} ms" } ?: if (app.status == OverviewApp.Status.down) "–" else null
    response?.let { Fact(Icons.Zap, R.string.fact_response, it) }
    app.rating?.let { Fact(Icons.Star, R.string.fact_rating, say.decimal(it)) }
    app.stars?.let { Fact(Icons.Star, R.string.fact_stars, say.short(it)) }
}

@Composable
private fun Fact(icon: ImageVector, name: Int, value: String) = Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
    Icon(icon, stringResource(name), Modifier.size(16.dp), Hq.colors.inkSecond)
    Text(value, style = Type.body, maxLines = 1)
}

/** A bar per day, a dot for a day without people, red for a day the server was down. */
@Composable
private fun Bars(app: OverviewApp, overview: Overview) {
    val c = Hq.colors
    val wide = Hq.wide
    val count = if (wide) 30 else 14
    val bar = if (wide) 9.dp else 5.dp
    val gap = if (wide) 4.dp else 3.dp
    val outages = remember(overview) { outageDays(overview.events, app.slug) }
    val today = remember(overview) { dayOf(millis(overview.generatedAt)) }
    // Two is the least a full bar stands for, so one person does not look like a crowd.
    val most = maxOf(2L, app.bars.maxOfOrNull { it ?: 0 } ?: 0)
    Canvas(Modifier.size((bar + gap) * count - gap, if (wide) 40.dp else 32.dp).clearAndSetSemantics {}) {
        val round = CornerRadius(2.5.dp.toPx())
        for (i in 0 until count) {
            val ago = count - 1 - i
            // A short period says nothing about the days before it.
            if (app.bars.isNotEmpty() && ago >= app.bars.size) continue
            val value = app.bars.getOrNull(app.bars.size - 1 - ago) ?: 0
            val height = if (value > 0) maxOf(bar.toPx(), value.toFloat() / most * size.height) else 5.dp.toPx()
            val color = if (value == 0L) c.neutral else if (today.minusDays(ago.toLong()).toString() in outages) c.dangerFill else c.of(app.slug)
            drawRoundRect(color, Offset(i * (bar + gap).toPx(), size.height - height), Size(bar.toPx(), height), round)
        }
    }
}

@Composable
private fun NotReleased(app: AppSlug) = Message(
    stringResource(R.string.not_released, app.title),
    stringResource(R.string.not_released_text),
    { AppLogo(app, 72.dp, 22.dp) },
)
