package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppDetails
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.DayValue
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.Overview
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.api.OverviewDetail

/** The apps that live on GitHub, without a server of their own. */
val REPO_APPS = setOf(AppSlug.pairdraw, AppSlug.awet)

/** An app that lives on GitHub: its downloads are what people are for the others. */
@Composable
fun RepoPage(overview: Overview, app: OverviewApp, detail: OverviewDetail, details: Details, receivedAt: Long, stale: HqException?, pull: Pull) {
    if (details.coming) {
        Loading(chart = true)
        DetailGrid(List(4) { Cell { BoneSection(bars = if (it == 0) 4 else 3) } } + Cell { BoneSection(rows = 3) } + Cell { BoneSection(rows = 2) })
        return
    }
    val data = details.data
    val repo = data?.repo
    if (repo == null) {
        // Without GitHub's own numbers the page is what the first read knows.
        Headline(overview, receivedAt, stale)
        details.Failed(if (data == null) details.whyNothing() else stringResource(R.string.no_repo_details), Modifier.column().padding(top = 34.dp))
        AppDetail(overview, app, detail, details, receivedAt, stale = stale != null)
        return
    }
    val now = serverNow(millis(overview.generatedAt), receivedAt, 30_000)
    // Nearly all of this page is of the second read, so its age counts first.
    Downloads(overview, app, repo, details.old ?: stale?.let { it to millis(overview.generatedAt) }, now, pull)
    RepoTiles(repo, data)
    val newest = repo.versions.firstOrNull()?.version
    DetailGrid(
        listOfNotNull(
            Cell { Shares(stringResource(R.string.downloads_by_version), null, stringResource(R.string.no_downloads), repo.versions.map { it.version to it.downloads }, ofAll = false) },
            Cell { Shares(stringResource(R.string.by_file), newest?.let { stringResource(R.string.of_version, it) }, stringResource(R.string.no_files), repo.files.map { it.name to it.count }) },
            Cell { Shares(stringResource(R.string.came_from), stringResource(R.string.fourteen_days), stringResource(R.string.no_visits), repo.referrers.map { it.name to it.count }) },
            siteCell(data),
            Cell { Issues(repo) },
            Cell { Builds(overview, detail, now) },
        ),
    )
}

/** The downloads of this week, and the line of every day before. */
@Composable
private fun Downloads(overview: Overview, app: OverviewApp, repo: AppDetails.Repo, old: Pair<HqException, Long>?, now: Long, pull: Pull) {
    val say = LocalSay.current
    val week = repo.downloadsThisWeek
    val label = when {
        week == null -> R.string.downloads_ever
        Hq.wide -> R.string.downloads_this_week
        else -> R.string.downloads_word
    }
    Hero(say.count(week ?: repo.downloadsTotal), stringResource(label), side = { AppSide(overview, app, repo.url) }) {
        when {
            old != null -> Staleness(old.first, old.second)
            week == null -> Note(stringResource(R.string.weekly_later))
            repo.downloadsDelta == null -> Note(stringResource(R.string.since_start, say.count(repo.downloadsTotal)))
            else -> Change(repo.downloadsDelta)
        }
    }
    // The line has a place for days with a number only; GitHub's first days have none.
    val line = remember(repo, overview.days) {
        repo.downloadsPerDay.takeLast(overview.days).mapNotNull { day -> day.value?.let { DayValue(day.date, it) } }
    }
    val events = remember(overview) { overview.events.map { it.onLine() } }
    // The first day has nothing to compare: no line then.
    if (line.size > 1) {
        Timeline(line, events, stringResource(R.string.downloads_per_day), quiet = old != null, pull, unit = UnitWord.Downloads, now = dayOf(now).toString())
    } else {
        // Pulling the page needs something to pull.
        Box(Modifier.fillMaxWidth().height(24.dp))
    }
}

@Composable
private fun RepoTiles(repo: AppDetails.Repo, data: AppDetails) {
    val say = LocalSay.current
    val wide = Hq.wide
    val name = @Composable { long: Int, short: Int -> stringResource(if (wide) long else short) }
    Tiles(
        listOf(
            Measure(stringResource(R.string.measure_downloads), Icons.Download, say.short(repo.downloadsThisWeek ?: repo.downloadsTotal)),
            Measure(stringResource(R.string.measure_stars), Icons.Star, say.short(repo.stars)),
            Measure(name(R.string.measure_views, R.string.measure_views_short), Icons.Eye, repo.views?.let(say::short)),
            Measure(stringResource(R.string.measure_clones), Icons.Copy, repo.clones?.let(say::short)),
            Measure(name(R.string.measure_issues, R.string.measure_issues_short), Icons.CircleDot, say.short(repo.issues.open)),
            Measure(name(R.string.measure_site, R.string.measure_site_short), Icons.Globe, say.short(data.site.opened)),
        ),
    )
}

/** Bars next to each other: out of [ofAll] of them together, or against the longest. */
@Composable
private fun Shares(title: String, side: String?, empty: String, rows: List<Pair<String, Long>>, ofAll: Boolean = true) =
    Section(title, side = side?.let { { Quiet(it) } }) {
        val say = LocalSay.current
        if (rows.isEmpty()) return@Section Nothing(empty)
        val whole = (if (ofAll) rows.sumOf { it.second } else rows.maxOf { it.second }).coerceAtLeast(1)
        for ((name, count) in rows) BarRow(name, say.short(count), count.toDouble() / whole)
    }

@Composable
private fun Issues(repo: AppDetails.Repo) = Section(stringResource(R.string.issues_and_pulls)) {
    val say = LocalSay.current
    val web = LocalUriHandler.current
    val (open, unanswered, pulls) = repo.issues
    val row = @Composable { first: Boolean, icon: ImageVector, name: Int, count: Long, look: Look, path: String ->
        // Nothing there is calm and leads nowhere.
        ValueRow(first, stringResource(name), say.short(count), icon, look, calm = count == 0L, onClick = if (count == 0L) null else ({ runCatching { web.openUri(repo.url + path) } }))
    }
    row(true, Icons.MessageCircle, R.string.unanswered, unanswered, if (unanswered > 0) Look.Danger else Look.Plain, "/issues?q=is%3Aissue%20is%3Aopen%20comments%3A0")
    row(false, Icons.CircleDot, R.string.measure_issues, open, Look.Plain, "/issues")
    row(false, Icons.GitPullRequest, R.string.open_pulls, pulls, Look.Plain, "/pulls")
}
