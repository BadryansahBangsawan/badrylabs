package com.badrylabs.hq.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.Overview
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.api.OverviewDetail

/** The owner gets an alert above this share, so the bar turns red at the same point. */
private const val NEARLY_FULL = 0.8f

/** Everything `satu-app` has below the line. A part without data says so in one sentence. */
@Composable
fun AppDetail(overview: Overview, app: OverviewApp, detail: OverviewDetail, receivedAt: Long) {
    val now = serverNow(millis(overview.generatedAt), receivedAt, 30_000)
    Measures(app, detail)
    val builds = @Composable { Builds(overview, detail, now) }
    val crashes = @Composable { Crashes(detail) }
    val quotas = @Composable { Quotas(overview, detail) }
    val reviews = @Composable { Reviews(detail) }
    if (Hq.wide) {
        Column(Modifier.column().padding(top = 36.dp), Arrangement.spacedBy(28.dp)) {
            for ((left, right) in listOf(builds to crashes, quotas to reviews)) {
                Row(horizontalArrangement = Arrangement.spacedBy(64.dp)) {
                    Box(Modifier.weight(1f)) { left() }
                    Box(Modifier.weight(1f)) { right() }
                }
            }
        }
    } else {
        Column(Modifier.column().padding(top = 22.dp), Arrangement.spacedBy(22.dp)) {
            builds()
            crashes()
            quotas()
            reviews()
        }
    }
}

private class Measure(val name: Int, val icon: ImageVector, val value: String?)

@Composable
private fun Measures(app: OverviewApp, detail: OverviewDetail) {
    val say = LocalSay.current
    val measures = if (app.activeThisWeek == null) {
        listOf(
            Measure(R.string.measure_stars, Icons.Star, app.stars?.let(say::short)),
            Measure(R.string.measure_downloads, Icons.Download, app.downloads?.let(say::short)),
        )
    } else {
        listOf(
            Measure(R.string.measure_active, Icons.Users, say.short(app.activeThisWeek)),
            Measure(R.string.measure_new, Icons.UserPlus, detail.newAccounts?.let(say::short)),
            Measure(R.string.fact_response, Icons.Zap, app.responseMs?.let { "${say.count(it)} ms" }),
            Measure(R.string.measure_errors, Icons.ServerCrash, detail.serverErrorRate?.let(say::percent)),
            Measure(R.string.fact_crash, Icons.Bug, app.crashRate?.let(say::percent)),
            Measure(R.string.measure_installs, Icons.Download, detail.installs?.let(say::short)),
        )
    }
    val columns = if (Hq.widest) 6 else if (largeText && !Hq.wide) 2 else 3
    val gap = if (Hq.wide) 8.dp else 6.dp
    Column(Modifier.column(phone = 16.dp).padding(top = if (Hq.wide) 22.dp else 18.dp), Arrangement.spacedBy(gap)) {
        for ((line, row) in measures.chunked(columns).withIndex()) {
            Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
                // The first one is what the hero and the line show.
                row.forEachIndexed { i, measure -> MeasureTile(measure, line == 0 && i == 0, Modifier.weight(1f)) }
                repeat(columns - row.size) { Box(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun MeasureTile(measure: Measure, first: Boolean, modifier: Modifier) {
    val c = Hq.colors
    val wide = Hq.wide
    Column(
        modifier.background(if (first) c.soft else Color.Transparent, RoundedCornerShape(if (wide) 22.dp else 20.dp))
            .semantics(mergeDescendants = true) {}.padding(if (wide) 16.dp else 14.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (wide) Icon(measure.icon, null, Modifier.size(17.dp), if (first) c.ink else c.inkSecond)
            Text(measure.value ?: "–", style = Type.big.copy(fontSize = Type.big.fontSize * if (wide) 1.1f else 0.95f), maxLines = 1)
        }
        Text(stringResource(measure.name), Modifier.padding(top = 6.dp), c.inkSecond, style = if (wide) Type.second else Type.tiny)
    }
}

@Composable
private fun noKey(overview: Overview, source: Overview.Source): String? =
    if (source in overview.sourcesOff) stringResource(R.string.no_key_short, nameOf(source)) else null

@Composable
private fun Nothing(text: String) = Text(text, Modifier.padding(vertical = 12.dp), Hq.colors.inkSecond, style = Type.body)

@Composable
private fun Builds(overview: Overview, detail: OverviewDetail, now: Long) = Section(stringResource(R.string.build)) {
    val say = LocalSay.current
    val web = LocalUriHandler.current
    if (detail.builds.isEmpty()) Nothing(noKey(overview, Overview.Source.github) ?: stringResource(R.string.no_builds))
    detail.builds.forEachIndexed { i, build ->
        val url = build.url
        ListRow(i == 0, onClick = if (url == null) null else ({ runCatching { web.openUri(url) } })) {
            RowIcon(
                if (build.ok) Icons.Check else Icons.X,
                if (build.ok) Look.Ok else Look.Danger,
                stringResource(if (build.ok) R.string.build_ok else R.string.build_failed),
            )
            RowText(build.name, say.ago(build.at, now))
            if (url != null) Chevron()
        }
    }
}

@Composable
private fun Crashes(detail: OverviewDetail) = Section(stringResource(R.string.top_crashes)) {
    val say = LocalSay.current
    if (detail.topCrashes.isEmpty()) Nothing(stringResource(R.string.no_crashes))
    detail.topCrashes.forEachIndexed { i, crash ->
        ListRow(i == 0) {
            RowIcon(crashIcon(crash.title))
            RowText(crash.title, stringResource(R.string.crash_note, crash.androidVersion, crash.appVersion))
            Text(say.people(crash.people), style = Type.smallStrong)
        }
    }
}

private fun crashIcon(title: String): ImageVector = when {
    Regex("kamera|foto", RegexOption.IGNORE_CASE) in title -> Icons.Camera
    Regex("pdf|slip|berkas|file", RegexOption.IGNORE_CASE) in title -> Icons.FileX
    else -> Icons.Bug
}

@Composable
private fun Quotas(overview: Overview, detail: OverviewDetail) = Section(stringResource(R.string.cloudflare_quota)) {
    val say = LocalSay.current
    val c = Hq.colors
    if (detail.quotas.isEmpty()) Nothing(noKey(overview, Overview.Source.cloudflare) ?: stringResource(R.string.no_quota))
    for (quota in detail.quotas) {
        val (name, format) = when (quota.key) {
            OverviewDetail.Quota.Key.requests -> R.string.quota_requests to say::requests
            OverviewDetail.Quota.Key.photos -> R.string.quota_photos to say::bytes
            OverviewDetail.Quota.Key.database -> R.string.quota_database to say::bytes
        }
        val share = if (quota.limit > 0) (quota.used.toFloat() / quota.limit).coerceAtMost(1f) else 1f
        val full = share > NEARLY_FULL
        Column(Modifier.semantics(mergeDescendants = true) {}.padding(top = 11.dp, bottom = 11.dp)) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Text(stringResource(name), Modifier.weight(1f, fill = false), style = Type.body)
                Text(
                    stringResource(R.string.used_of, format(quota.used), format(quota.limit)),
                    Modifier.padding(start = 12.dp),
                    if (full) c.danger else Color.Unspecified,
                    style = Type.smallStrong,
                )
            }
            Box(Modifier.padding(top = 9.dp).fillMaxWidth().height(8.dp).clip(CircleShape).background(c.soft)) {
                Box(Modifier.widthIn(min = 8.dp).fillMaxWidth(share).fillMaxHeight().background(if (full) c.dangerFill else c.ink, CircleShape))
            }
        }
    }
}

@Composable
private fun Reviews(detail: OverviewDetail) {
    val say = LocalSay.current
    val reviews = detail.reviews
    Section(
        stringResource(R.string.reviews),
        side = reviews?.let { { Quiet(stringResource(R.string.used_of, say.decimal(it.average), say.count(it.count))) } },
    ) {
        if (reviews == null || reviews.items.isEmpty()) Nothing(stringResource(R.string.no_reviews))
        reviews?.items?.forEachIndexed { i, review ->
            if (i > 0) Rule()
            Row(Modifier.semantics(mergeDescendants = true) {}.padding(vertical = 14.dp), Arrangement.spacedBy(14.dp)) {
                val stars = "${review.stars} ${stringResource(R.string.stars)}"
                Row(
                    Modifier.size(44.dp).background(Hq.colors.soft, RoundedCornerShape(14.dp)).semantics { contentDescription = stars },
                    Arrangement.spacedBy(3.dp, Alignment.CenterHorizontally),
                    Alignment.CenterVertically,
                ) {
                    Text(review.stars.toString(), style = Type.strong)
                    Icon(Icons.Star, null, Modifier.size(13.dp))
                }
                Column(Modifier.weight(1f)) {
                    Text(review.text, style = Type.body)
                    Text("${say.day(review.date)} · ${review.version}", Modifier.padding(top = 4.dp), Hq.colors.inkSecond, style = Type.second)
                }
            }
        }
    }
}
