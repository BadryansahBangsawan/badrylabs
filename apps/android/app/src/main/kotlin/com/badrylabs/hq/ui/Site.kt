package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.clickable
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.Site
import com.badrylabs.hq.api.StoriesPage
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.api.StoryState
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.data.Stored
import com.badrylabs.hq.nav.Destination

/** `situs`: who came, what they see, and what they wrote. */
@Composable
fun SitePage(app: AppSlug?, work: Work) {
    val say = LocalSay.current
    val screen = live(LocalHq.current.repository, Screens.site)
    val (stored, refreshing, error) = screen.now()
    var publishing by rememberSaveable { mutableStateOf(false) }
    val pull = rememberPull()
    var filter by rememberSaveable { mutableStateOf<StoryState?>(null) }
    var page by rememberSaveable { mutableIntStateOf(1) }
    val list = Screens.stories(filter, page)
    val stories = live(LocalHq.current.repository, list)
    SideEffect { work.storyList = list }

    fun again() {
        screen.again()
        stories.again()
    }
    Page(pull, refreshing, ::again, ballFromTop = stored == null) {
        if (stored == null) {
            if (refreshing || error == null) Loading(chart = true) else LoadFailed(whyNothingCame(error), ::again)
            return@Page
        }
        val site = stored.value
        val line = remember(site) { lineOf(site.visits.line, 30, stored.at) }
        val post = stringResource(R.string.instagram_post)
        val releases = AppSlug.entries.associate { it.name to stringResource(R.string.release_of, it.title) }
        val events = remember(site, post, releases) {
            site.visits.markers.map { marker ->
                val slug = AppSlug.entries.find { it.name == marker.source }
                LineEvent(
                    "${marker.source}-${marker.date}", marker.date, marker.date, releases[marker.source] ?: post,
                    if (slug == null) LineEvent.Kind.Instagram else LineEvent.Kind.App, slug,
                )
            }
        }
        Hero(
            say.count(site.visits.thisWeek),
            stringResource(if (Hq.wide) R.string.visits_long else R.string.visits),
            note = {
                when {
                    error != null -> Staleness(error, stored.at)
                    line.all { it.value == 0L } -> Note(stringResource(R.string.nobody_yet))
                    else -> Change(site.visits.deltaFromLastWeek)
                }
            },
        )
        Timeline(line, events, stringResource(R.string.visitors_per_day), quiet = error != null, pull)

        val apps = @Composable { SiteApps(site, app, work) { VersionButton(site) { publishing = true } } }
        val written = @Composable {
            SiteStories(stories, filter, page, { filter = it; page = 1 }) { page = it }
        }
        if (Hq.widest) {
            Row(Modifier.column().padding(top = 36.dp), Arrangement.spacedBy(64.dp)) {
                Box(Modifier.weight(1f)) { apps() }
                Box(Modifier.width(416.dp)) { written() }
            }
        } else {
            // The stories first: they are what changes.
            Column(Modifier.column().padding(top = 24.dp), Arrangement.spacedBy(22.dp)) {
                written()
                apps()
            }
        }
        if (publishing) PublishSheet(site, null, work, onPublished = {}) { publishing = false }
    }
}

/** Says whether visitors see what is on this screen, and opens the way to change that. */
@Composable
private fun VersionButton(site: Site, onClick: () -> Unit) {
    val changes = remember(site) { pendingChanges(site.draft, site.published, site.hasChanges).size }
    val published = site.published
    if (changes > 0) {
        val words = if (published == null) stringResource(R.string.publish) else stringResource(R.string.publish_count, changes)
        Pill(words, small = true, onClick = onClick)
    } else if (published != null) {
        Box(
            Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onClick).heightIn(min = 44.dp).padding(horizontal = 8.dp),
            Alignment.Center,
        ) { Quiet(stringResource(R.string.version_live, published.version)) }
    }
}

/** What people wrote on the site, the newest first. */
@Composable
private fun SiteStories(
    stories: Live<StoriesPage>,
    filter: StoryState?,
    page: Int,
    onFilter: (StoryState?) -> Unit,
    onPage: (Int) -> Unit,
) {
    val say = LocalSay.current
    val (stored, refreshing, error) = stories.now()
    // While another page is on its way the last one stays, a little lighter.
    var last by remember { mutableStateOf<Stored<StoriesPage>?>(null) }
    SideEffect { if (stored != null) last = stored }
    val shown = stored ?: last?.takeIf { refreshing }
    val fresh = shown?.value?.newCount ?: 0
    val filters = @Composable {
        Row {
            for ((value, name) in listOf(
                null to stringResource(R.string.all),
                StoryState.NEW to if (fresh > 0) stringResource(R.string.filter_new_count, say.count(fresh)) else stringResource(R.string.filter_new),
                StoryState.archived to stringResource(R.string.filter_archived),
            )) {
                val chosen = filter == value
                Box(
                    Modifier.clip(CircleShape).selectable(chosen, role = Role.Tab) { onFilter(value) }
                        .heightIn(min = 44.dp).padding(horizontal = 8.dp),
                    Alignment.Center,
                ) { Text(name, color = if (chosen) Hq.colors.ink else Hq.colors.inkSecond, style = if (chosen) Type.smallStrong else Type.small) }
            }
        }
    }
    Section(stringResource(R.string.stories), side = if (largeText) null else filters) {
        if (largeText) filters()
        if (shown == null) {
            if (refreshing || error == null) {
                val name = stringResource(R.string.loading)
                Column(Modifier.semantics { contentDescription = name }) { BoneRows() }
            } else {
                Again(stringResource(R.string.stories_failed), stories::again)
            }
            return@Section
        }
        Column(Modifier.graphicsLayer { alpha = if (stored == null) 0.6f else 1f }) {
            val items = shown.value.items
            items.forEachIndexed { i, story -> StoryRow(story, i == 0, shown.at) }
            if (items.isEmpty()) {
                val words = when {
                    page > 1 -> R.string.empty_page
                    filter == StoryState.NEW -> R.string.no_new_stories
                    filter == StoryState.archived -> R.string.no_archived
                    else -> R.string.no_stories
                }
                Text(stringResource(words), Modifier.padding(vertical = 16.dp), Hq.colors.inkSecond, style = Type.body)
            }
            val pages = ((shown.value.total + Screens.STORIES_PER_PAGE - 1) / Screens.STORIES_PER_PAGE).toInt().coerceAtLeast(1)
            if (pages > 1 || page > 1) Pager(page, pages, shown.value.total, onPage)
        }
    }
}

@Composable
private fun StoryRow(story: Story, first: Boolean, now: Long) {
    val nav = LocalNav.current
    val (icon, name) = when (story.state) {
        StoryState.NEW -> Icons.MessageCircle to R.string.story_new
        StoryState.read -> Icons.MessageCircle to R.string.story_read
        StoryState.answered -> Icons.Reply to R.string.story_answered
        StoryState.archived -> Icons.Archive to R.string.story_archived
    }
    ListRow(first, height = if (Hq.wide) 73.dp else 69.dp, onClick = { nav.open(Destination.Story(story.id)) }, chosen = LocalPane.current != null && (nav.asides.lastOrNull() as? Destination.Story)?.id == story.id) {
        RowIcon(icon, if (story.state == StoryState.NEW) Look.Fresh else Look.Plain, stringResource(name))
        RowText(story.name, story.text)
        Quiet(LocalSay.current.recent(story.createdAt, now))
    }
}

@Composable
private fun Pager(page: Int, pages: Int, total: Long, onPage: (Int) -> Unit) {
    val say = LocalSay.current
    val from = (page - 1L) * Screens.STORIES_PER_PAGE + 1
    val to = minOf(total, page.toLong() * Screens.STORIES_PER_PAGE)
    Row(Modifier.fillMaxWidth().padding(top = 12.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Quiet(if (from <= to) stringResource(R.string.range, say.count(from), say.count(to), say.count(total)) else "", Modifier.weight(1f))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Step(Icons.ChevronLeft, R.string.previous_page, page > 1) { onPage(page - 1) }
            Step(Icons.ChevronRight, R.string.next_page, page < pages) { onPage(page + 1) }
        }
    }
}

@Composable
private fun Step(icon: androidx.compose.ui.graphics.vector.ImageVector, name: Int, on: Boolean, onClick: () -> Unit) {
    if (on) {
        RoundButton(icon, stringResource(name), onClick = onClick)
    } else {
        // Keeps its place, says nothing.
        Box(Modifier.size(44.dp).graphicsLayer { alpha = 0.5f }.clip(CircleShape), Alignment.Center) {
            androidx.compose.material3.Icon(icon, null, Modifier.size(19.dp), Hq.colors.inkSecond)
        }
    }
}
