package com.badrylabs.hq.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
import com.badrylabs.hq.control.opsApp

/** The owner gets an alert above this share, so the bar turns red at the same point. */
private const val NEARLY_FULL = 0.8

/** Everything `satu-app` has below the line. A part without data says so in one sentence. */
@Composable
fun AppDetail(overview: Overview, app: OverviewApp, detail: OverviewDetail, details: Details, receivedAt: Long, stale: Boolean) {
    val now = serverNow(millis(overview.generatedAt), receivedAt, 30_000)
    Tiles(measuresOf(app, detail, overview.generatedAt))
    AppSections(app.slug, details, detail.organizationsTotal, now, receivedAt, stale)
    // An app outside Play has nothing to wait for, so the missing key is not its reason.
    val noStore = if (detail.inPlay == false) stringResource(R.string.not_in_play) else noKey(overview, Overview.Source.play)
    DetailGrid(
        listOfNotNull(
            Cell { Builds(overview, detail, now) },
            Cell { Crashes(detail, noStore) },
            Cell { Quotas(overview, detail) },
            Cell { Reviews(detail, noStore) },
            siteCell(details.data),
        ),
        top = if (opsApp(app.slug) == null) 22.dp else 30.dp,
        wideTop = if (opsApp(app.slug) == null) 36.dp else 56.dp,
        gap = 22.dp,
        wideGap = 28.dp,
    )
}

@Composable
private fun measuresOf(app: OverviewApp, detail: OverviewDetail, generatedAt: String): List<Measure> {
    val say = LocalSay.current
    val active = app.activeThisWeek ?: return listOf(
        Measure(stringResource(R.string.measure_stars), Icons.Star, app.stars?.let(say::short)),
        Measure(stringResource(R.string.measure_downloads), Icons.Download, app.downloads?.let(say::short)),
    )
    // Play is a few days behind, and says so once the number is not of today.
    val today = dayOf(millis(generatedAt)).toString()
    val until = @Composable { date: String? -> date?.takeIf { it < today }?.let { stringResource(R.string.until_day, say.day(it)) } }
    // ANR has no place of its own in the drawing, so it shares the one of the crashes. Both usually
    // run to the same day, which is then said once.
    val anr = detail.anrRate?.let { stringResource(R.string.anr_rate, say.percent(it)) }
    val anrUntil = if (detail.anrDate == app.crashDate) null else until(detail.anrDate)?.let { stringResource(R.string.anr_rate, it) }
    return listOf(
        Measure(stringResource(R.string.measure_active), Icons.Users, say.short(active)),
        Measure(stringResource(R.string.measure_new), Icons.UserPlus, detail.newAccounts?.let(say::short)),
        Measure(stringResource(R.string.fact_response), Icons.Zap, app.responseMs?.let { "${say.count(it)} ms" }),
        Measure(stringResource(R.string.measure_errors), Icons.ServerCrash, detail.serverErrorRate?.let(say::percent)),
        Measure(
            listOfNotNull(stringResource(R.string.fact_crash), anr).joinToString(" · "),
            Icons.Bug,
            app.crashRate?.let(say::percent),
            listOfNotNull(until(app.crashDate), anrUntil).joinToString(),
        ),
        Measure(stringResource(R.string.measure_installs), Icons.Download, detail.installs?.let(say::short), until(detail.installsDate)),
    )
}

@Composable
private fun noKey(overview: Overview, source: Overview.Source): String? =
    if (source in overview.sourcesOff) stringResource(R.string.no_key_short, nameOf(source)) else null

@Composable
fun Nothing(text: String) = Text(text, Modifier.padding(vertical = 12.dp), Hq.colors.inkSecond, style = Type.body)

@Composable
fun Builds(overview: Overview, detail: OverviewDetail, now: Long) = Section(stringResource(R.string.build)) {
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
private fun Crashes(detail: OverviewDetail, noStore: String?) = Section(stringResource(R.string.top_crashes)) {
    val say = LocalSay.current
    if (detail.topCrashes.isEmpty()) Nothing(noStore ?: stringResource(R.string.no_crashes))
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
    if (detail.quotas.isEmpty()) Nothing(noKey(overview, Overview.Source.cloudflare) ?: stringResource(R.string.no_quota))
    for (quota in detail.quotas) {
        val (name, format) = when (quota.key) {
            OverviewDetail.Quota.Key.requests -> R.string.quota_requests to say::requests
            OverviewDetail.Quota.Key.photos -> R.string.quota_photos to say::bytes
            OverviewDetail.Quota.Key.database -> R.string.quota_database to say::bytes
        }
        val share = if (quota.limit > 0) quota.used.toDouble() / quota.limit else 1.0
        BarRow(stringResource(name), stringResource(R.string.used_of, format(quota.used), format(quota.limit)), share, danger = share > NEARLY_FULL)
    }
}

@Composable
private fun Reviews(detail: OverviewDetail, noStore: String?) {
    val say = LocalSay.current
    val reviews = detail.reviews
    Section(
        stringResource(R.string.reviews),
        side = reviews?.let { { Quiet(stringResource(R.string.used_of, say.decimal(it.average), say.count(it.count))) } },
    ) {
        if (reviews == null || reviews.items.isEmpty()) Nothing(noStore ?: stringResource(R.string.no_reviews))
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
