package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppDetails
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.control.Shelf
import com.badrylabs.hq.control.opsApp
import com.badrylabs.hq.data.ScreenData

private const val SAME_READ_MS = 60_000L

/** The second read of the page of an app: what the app itself tells, GitHub and badrylabs.com. */
class Details(private val screen: ScreenData<AppDetails>, val again: () -> Unit) {
    val data get() = screen.stored?.value

    /** Why the numbers could not be renewed, and when they came. */
    val old get() = screen.error?.let { error -> screen.stored?.let { error to it.at } }
    val coming get() = data == null && (screen.refreshing || screen.error == null)

    @Composable
    fun whyNothing(): String = screen.error?.let { whyNothingCame(it) } ?: stringResource(R.string.no_answer)

    @Composable
    fun Failed(text: String, modifier: Modifier) = PartFailed(text, again, modifier, busy = screen.refreshing)

    /** From when the numbers are, unless the page says so already: it is [stale] itself, [since] the same time. */
    @Composable
    fun Age(stale: Boolean, since: Long) {
        val (error, at) = old ?: return
        if (stale && at > since - SAME_READ_MS) return
        Failed(oldSince(error, at), Modifier.column().padding(top = if (Hq.wide) 42.dp else 34.dp))
    }
}

/** A part whose numbers did not come, or that is asked again. The rest of the page stays. */
@Composable
fun PartFailed(text: String, onRetry: () -> Unit, modifier: Modifier = Modifier, busy: Boolean = false) =
    Box(modifier.semantics { liveRegion = LiveRegionMode.Polite }) { Again(text, busy, onRetry) }

/** What the app itself tells: its groups of numbers and the businesses that need a look. */
@Composable
fun AppSections(app: AppSlug, details: Details, businesses: Long?, now: Long, receivedAt: Long, stale: Boolean) {
    if (opsApp(app) == null) return
    if (details.coming) return Coming(app)
    val data = details.data
    val sections = data?.sections
    if (sections == null) {
        val why = when {
            data == null -> details.whyNothing()
            data.silent -> stringResource(R.string.app_silent, app.title)
            else -> stringResource(R.string.app_unconnected, app.title)
        }
        details.Failed(why, Modifier.column().padding(top = if (Hq.wide) 42.dp else 34.dp))
        return
    }
    details.Age(stale, receivedAt)
    val page = groupsOf(app, sections)
    val today = dayOf(now).toString()
    val (first, rest) = page.groups.partition { it.shape == Shape.Pick }
    DetailGrid(
        first.map { Cell(wide = true) { GroupSection(app, it, businesses, today) } } +
            listOfNotNull(if (page.looks.isEmpty()) null else Cell { Attentions(app, page.looks, businesses) }) +
            rest.map { Cell(wide = it.shape == Shape.Versions) { GroupSection(app, it, businesses, today) } },
    )
}

@Composable
private fun Attentions(app: AppSlug, looks: List<Attention>, businesses: Long?) {
    val nav = LocalNav.current
    val say = LocalSay.current
    Section(stringResource(R.string.to_look_at), side = businesses?.let { { Quiet(stringResource(R.string.of_businesses, say.count(it))) } }) {
        looks.forEachIndexed { i, (section, metric) ->
            val words = wordsOf(section, metric)
            val some = (metric.value ?: 0.0) > 0
            ValueRow(
                i == 0,
                say.name(words),
                say.metric(metric.value, metric.unit),
                words.icon,
                if (words.danger && some) Look.Danger else Look.Plain,
                calm = !some,
                onClick = if (words.filter == null || !some) null else ({ nav.list(app, Shelf.Businesses, words.filter) }),
            )
        }
    }
}

@Composable
private fun GroupSection(app: AppSlug, group: Group, businesses: Long?, now: String) {
    val say = LocalSay.current
    val color = Hq.colors.of(app)
    val title = group.title?.let { stringResource(it) } ?: group.own
    val items = group.metrics.map { it to wordsOf(group.key, it) }
    val versions = group.metrics.filter { it.isVersion }
    if (group.shape == Shape.Versions && versions.isNotEmpty()) {
        val all = versions.sumOf { it.value ?: 0.0 }.coerceAtLeast(1.0)
        val average = group.metrics.find { it.key == "perAccount" }?.value
        Section(title, side = average?.let { { Quiet(stringResource(R.string.per_account, say.decimal(it))) } }) {
            for ((metric, words) in items) if (metric.isVersion) BarRow(say.name(words), say.metric(metric.value, metric.unit), metric.value?.div(all), color)
            // The two that stand in the title or say the same as all versions together.
            items.filter { (metric) -> !metric.isVersion && metric.key !in listOf("perAccount", "signedIn") }
                .forEachIndexed { i, (metric, words) -> ValueRow(i == 0, say.name(words), say.metric(metric.value, metric.unit)) }
        }
        return
    }
    Section(title, side = group.side?.let { { Quiet(stringResource(it)) } }) {
        if (group.shape == Shape.Pick) {
            Box(Modifier.padding(top = 7.dp)) { PickNumbers(title, items, color, now, low = group.key == "family") }
            return@Section
        }
        // Without the number of all businesses the longest bar is the most used one.
        val whole = when (group.shape) {
            Shape.Percent -> 100.0
            else -> businesses?.toDouble() ?: group.metrics.maxOf { it.value ?: 0.0 }
        }.coerceAtLeast(1.0)
        items.forEachIndexed { i, (metric, words) ->
            val value = say.metric(metric.value, metric.unit, words.unit)
            if (group.shape == Shape.Percent || group.shape == Shape.Share) {
                BarRow(say.name(words), value, metric.value?.div(whole), color)
            } else {
                ValueRow(i == 0, say.name(words), value, words.icon)
            }
        }
    }
}

/** The parts of today's drawing, so nothing below them moves when the numbers come. */
@Composable
private fun Coming(app: AppSlug) {
    val name = stringResource(R.string.loading_details)
    val work = app == AppSlug.catatkerja
    val tiles = if (Hq.widest) 86.dp else if (Hq.wide) 180.dp else 156.dp
    val chart = if (work) { if (Hq.wide) 120.dp else 90.dp } else if (Hq.wide) 100.dp else 80.dp
    val first = Cell(wide = true) {
        Column {
            Box(Modifier.heightIn(min = 44.dp), Alignment.CenterStart) { Bone(Modifier.size(112.dp, 16.dp)) }
            Bone(Modifier.padding(top = 7.dp).fillMaxWidth().height(tiles), 22.dp)
            Bone(Modifier.padding(top = 18.dp, bottom = 28.dp).fillMaxWidth().height(chart), 20.dp)
        }
    }
    Column(Modifier.semantics { contentDescription = name }) {
        DetailGrid(
            listOf(first) + if (work) {
                listOf(Cell { BoneSection(rows = 4) }, Cell { BoneSection(bars = 5) })
            } else {
                listOf(Cell { BoneSection(bars = 3) }, Cell { BoneSection(rows = 2) }, Cell(wide = true) { BoneSection(bars = 2) })
            },
        )
    }
}

/** What badrylabs.com brought. An app nobody opened there has no such part. */
fun siteCell(details: AppDetails?): Cell? = details?.takeIf { it.site.opened > 0 }?.let { Cell { SiteSection(it) } }

@Composable
private fun SiteSection(details: AppDetails) = Section(stringResource(R.string.from_the_site), side = { Quiet(stringResource(R.string.thirty_days)) }) {
    val (opened, pressed, pressedRepo) = details.site
    val rows = listOfNotNull(
        stringResource(R.string.opened_page, details.slug.title) to opened,
        stringResource(if (details.slug == AppSlug.pairdraw) R.string.pressed_download else R.string.pressed_link) to pressed,
        if (details.repo == null) null else stringResource(R.string.pressed_github) to pressedRepo,
    )
    val most = rows.maxOf { it.second }.toDouble()
    for ((name, count) in rows) BarRow(name, LocalSay.current.short(count), count / most, Hq.colors.of(details.slug))
}
