package com.badrylabs.hq.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OpsAccount
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.control.Control
import com.badrylabs.hq.control.Filter
import com.badrylabs.hq.control.Lists
import com.badrylabs.hq.control.Part
import com.badrylabs.hq.control.Question
import com.badrylabs.hq.control.SEARCH_MAX
import com.badrylabs.hq.control.Shelf
import com.badrylabs.hq.control.opsApp
import com.badrylabs.hq.control.slug
import com.badrylabs.hq.control.sourcesOf
import com.badrylabs.hq.nav.Destination
import kotlinx.coroutines.delay

private const val TYPING_MS = 300L

/** `pengguna` and `usaha`: the people and the businesses of the apps, or the people of one [business]. */
@Composable
fun PeoplePage(app: AppSlug?, business: String? = null) {
    val nav = LocalNav.current
    val ops = app?.let(::opsApp)
    if (app != null && ops == null) {
        return Plain(stringResource(R.string.no_accounts, app.title), stringResource(R.string.no_accounts_text)) {
            AppLogo(app, 72.dp, 22.dp)
        }
    }
    val shelf = if (business != null || ops == OpsAppSlug.catatsaldo) Shelf.People else nav.shelf
    // Another list starts without the filter and the words of this one.
    key(shelf) { People(ops, shelf, business) }
}

@Composable
private fun People(app: OpsAppSlug?, shelf: Shelf, business: String?) {
    val nav = LocalNav.current
    val control = LocalHq.current.control
    var filter by rememberSaveable { mutableStateOf(nav.filter ?: Filter.All) }
    var typed by rememberSaveable { mutableStateOf("") }
    var words by rememberSaveable { mutableStateOf("") }
    val list = rememberLazyListState()
    LaunchedEffect(nav.filter) {
        filter = nav.filter ?: return@LaunchedEffect
        nav.filter = null
        typed = ""
        words = ""
        list.scrollToItem(0)
    }
    val model = viewModel(key = "rows:$app:$shelf:$business") { Lists(control, sourcesOf(app, shelf, business), shelf, business) }
    val parts by model.parts.collectAsStateWithLifecycle()
    LaunchedEffect(model, filter, words) { model.ask(Question(filter, words)) }
    LifecycleStartEffect(model) {
        model.watch()
        onStopOrDispose { model.leave() }
    }
    LaunchedEffect(typed) {
        delay(TYPING_MS)
        words = typed.trim()
    }
    val switch: (@Composable () -> Unit)? = if (app == OpsAppSlug.catatsaldo || business != null) null else ({
        Segments(
            listOf(Shelf.Businesses to stringResource(R.string.shelf_businesses), Shelf.People to stringResource(R.string.shelf_people)),
            shelf,
            { nav.shelf = it },
            if (Hq.wide) Modifier.width(260.dp) else Modifier,
        )
    })
    FollowScroll(remember(list) { { if (list.firstVisibleItemIndex > 0) FAR else list.firstVisibleItemScrollOffset } })
    val end by remember { derivedStateOf { list.layoutInfo.let { it.totalItemsCount - (it.visibleItemsInfo.lastOrNull()?.index ?: 0) < 6 } } }
    val first = parts.first()
    if (model.alone) {
        LaunchedEffect(end, first.asked, first.moreFailed, first.loading) { if (end && !first.moreFailed) model.more(first.app) }
    }
    val beside = LocalPane.current != null
    val top = Top(shelf, business, filter, words, parts)
    Refreshable(rememberPull(), parts.any { it.loading }, model::refresh, ballFromTop = true) {
        LazyColumn(Modifier.fillMaxSize().imePadding(), list, horizontalAlignment = Alignment.CenterHorizontally) {
            item("top", "top") {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    BarRoom()
                    top.Head(switch, model::refresh)
                    if (top.phase == Phase.Rows) {
                        val search = @Composable {
                            SearchField(stringResource(if (shelf == Shelf.People) R.string.search_people else R.string.search_businesses), typed, { typed = it }) { words = typed.trim() }
                        }
                        val chips: (@Composable () -> Unit)? = if (top.onlySearch) null else ({ Chips(top, filter) { filter = it } })
                        if (Hq.wide) {
                            Row(Modifier.column().padding(top = 30.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
                                Box(Modifier.weight(1f)) { chips?.invoke() }
                                Box(Modifier.width(300.dp)) { search() }
                            }
                        } else {
                            Box(Modifier.column().padding(top = 14.dp)) { search() }
                            if (chips != null) Box(Modifier.padding(top = 14.dp).fillMaxWidth()) { chips() }
                        }
                    }
                    if (top.phase == Phase.Rows && top.nothing) {
                        top.Nothing { text, chip ->
                            if (text) {
                                typed = ""
                                words = ""
                            }
                            if (chip) filter = Filter.All
                        }
                    }
                    // The name of an app brings room of its own.
                    if (model.alone && top.phase == Phase.Rows && !top.nothing) Spacer(Modifier.height(14.dp))
                }
            }
            if (top.phase == Phase.Rows && !top.nothing) {
                for (part in parts) {
                    // Another app may still have what is looked for.
                    if (!model.alone && part.loaded && part.total == 0L) continue
                    if (!model.alone) item("app:${part.app}", "app") { AppLine(part) }
                    if (!part.loaded) {
                        item("state:${part.app}", "state") { Box(Modifier.column()) { Silent(part) { model.load(part.app) } } }
                        continue
                    }
                    items(part.items.size, { "${part.app}.${part.items[it].id}" }, { "row" }) { i ->
                        val row = part.items[i]
                        val to = if (row is OpsAccount) Destination.Person(part.app, row.id) else Destination.Business(row.id)
                        Box(Modifier.column().graphicsLayer { alpha = if (part.older) 0.6f else 1f }) {
                            OpsRowLine(row, i == 0, part.at, chosen = beside && nav.asides.lastOrNull() == to) { nav.open(to) }
                        }
                    }
                }
                if (model.alone && first.loaded) {
                    item("end", "end") {
                        Box(Modifier.column()) {
                            if (first.moreFailed) {
                                Again(stringResource(R.string.more_failed)) { model.more(first.app) }
                            } else if (first.hasMore) {
                                val name = stringResource(R.string.loading_more)
                                Column(Modifier.padding(top = 12.dp).semantics { contentDescription = name }) { BoneRows() }
                            }
                        }
                    }
                }
            }
            item("room", "room") { DockRoom() }
        }
    }
}

private const val FAR = 10_000

private enum class Phase { Loading, Failed, Nobody, Rows }

/** What stands above the rows, worked out from what every app has said so far. */
private class Top(val shelf: Shelf, val business: String?, val filter: Filter, val words: String, val parts: List<Part>) {
    val loaded = parts.filter { it.loaded }
    private val narrowed = words.isNotEmpty() || filter != Filter.All || business != null
    val total = loaded.sumOf { it.total }
    val nothing = loaded.size == parts.size && total == 0L && parts.none { it.older }
    val onlySearch = nothing && words.isNotEmpty()
    fun count(filter: Filter) = loaded.sumOf { it.counts?.get(filter) ?: 0 }
    val phase = when {
        loaded.isEmpty() && !narrowed -> if (parts.any { it.loading || it.error == null }) Phase.Loading else Phase.Failed
        loaded.size == parts.size && !narrowed && count(Filter.All) == 0L -> Phase.Nobody
        else -> Phase.Rows
    }

    /** The name of the business, once one of its people has said it. */
    @Composable
    private fun nameOfBusiness(): String =
        loaded.firstNotNullOfOrNull { part -> part.items.firstNotNullOfOrNull { (it as? OpsAccount)?.organizationName } }
            ?: business?.let { LocalHq.current.control.seen(OpsAppSlug.catatkerja, it)?.name }
            ?: stringResource(R.string.this_business)

    @Composable
    private fun one() = stringResource(if (shelf == Shelf.People) R.string.word_people else R.string.word_businesses)

    @Composable
    private fun label(): String = when {
        words.isNotEmpty() -> stringResource(if (shelf == Shelf.People) R.string.people_match else R.string.businesses_match)
        filter.counted != null -> "${one()} ${stringResource(filter.counted)}"
        business != null -> stringResource(R.string.people_in, nameOfBusiness())
        else -> one()
    }

    @Composable
    fun Head(switch: (@Composable () -> Unit)?, onRetry: () -> Unit) {
        when (phase) {
            Phase.Loading -> Loading(chart = false)
            Phase.Failed -> {
                val silences = parts.map { silenceOf(it.error, it.app.slug.title) }
                val first = silences.first()
                // In the words of the apps, unless something else is wrong with one of them.
                if (first != null && silences.all { it != null }) {
                    LoadFailed((silences.drop(1) + stringResource(R.string.when_connected)).joinToString(". "), onRetry, first)
                } else {
                    LoadFailed(whyNothingCame(parts.first { silenceOf(it.error, "") == null }.error!!), onRetry)
                }
            }
            Phase.Nobody -> {
                Above("0", one(), null, switch)
                Message(
                    stringResource(if (shelf == Shelf.People) R.string.no_people else R.string.no_businesses),
                    stringResource(if (shelf == Shelf.People) R.string.no_people_text else R.string.no_businesses_text),
                    { Tile(Icons.Users) },
                    above = 48.dp,
                )
            }
            Phase.Rows -> Above(
                if (loaded.isEmpty()) "–" else LocalSay.current.count(total),
                label(),
                note(),
                switch.takeIf { !onlySearch || Hq.wide },
            )
        }
    }

    @Composable
    private fun note(): (@Composable () -> Unit)? {
        val stale = loaded.filter { it.error != null }
        val missing = parts.filter { !it.loaded && !it.loading }
        val text = when {
            loaded.isEmpty() || stale.isNotEmpty() -> null
            missing.isNotEmpty() -> stringResource(R.string.without_app, missing.joinToString { it.app.slug.title })
            filter != Filter.All || words.isNotEmpty() -> null
            else -> stringResource(R.string.active_week, LocalSay.current.count(count(Filter.Active)))
        }
        return when {
            stale.isNotEmpty() -> ({ Staleness(stale.first().error!!, stale.minOf { it.at }) })
            text != null -> ({ Note(text) })
            else -> null
        }
    }

    @Composable
    private fun Above(value: String, label: String, note: (@Composable () -> Unit)?, switch: (@Composable () -> Unit)?) {
        Hero(value, label, list = true, side = switch, note = note)
        if (switch != null && !Hq.widest) Row(Modifier.column().padding(top = 14.dp)) { switch() }
    }

    /** Nobody fits: what was looked for, and the way back to all of them. */
    @Composable
    fun Nothing(onClear: (words: Boolean, filter: Boolean) -> Unit) {
        val nav = LocalNav.current
        if (words.isNotEmpty()) {
            val asked = if (words.length > 60) "${words.take(60)}…" else words
            Message(stringResource(R.string.nothing_called, asked), stringResource(R.string.check_spelling), { Tile(Icons.SearchX) }, above = 48.dp) {
                Pill(stringResource(R.string.clear_search)) { onClear(true, true) }
            }
        } else {
            val title = if (filter.counted == null) stringResource(R.string.nobody_in) else stringResource(R.string.nothing_filtered, one(), stringResource(filter.counted))
            Message(title, stringResource(R.string.look_at_others), { Tile(Icons.SearchX) }, above = 48.dp) {
                Pill(stringResource(R.string.see_all)) {
                    if (filter == Filter.All) {
                        nav.shelf = Shelf.People
                        nav.go(Destination.Users)
                    } else {
                        onClear(false, true)
                    }
                }
            }
        }
    }

    /** The business this list is cut down to, with the way out. */
    @Composable
    fun Business() {
        if (business == null) return
        val nav = LocalNav.current
        val name = nameOfBusiness()
        Removable(name, stringResource(R.string.all_people_not, name)) {
            nav.shelf = Shelf.People
            nav.go(Destination.Users)
        }
    }
}

@Composable
private fun Chips(top: Top, filter: Filter, onChoose: (Filter) -> Unit) {
    val say = LocalSay.current
    val name = stringResource(R.string.filter_list)
    val wide = Hq.wide
    Row(
        Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = if (wide) 0.dp else 20.dp).selectableGroup().semantics { contentDescription = name },
        Arrangement.spacedBy(8.dp),
    ) {
        top.Business()
        if (filter.fromApp) {
            val label = stringResource(filter.label)
            Removable(label, stringResource(R.string.all_businesses_not, label.lowerFirst()), chosen = true) { onChoose(Filter.All) }
        }
        for (each in Filter.of(top.shelf, wide)) {
            val label = stringResource(if (wide) each.label else each.short)
            Chip(if (each == Filter.All || top.loaded.isEmpty()) label else "$label ${say.count(top.count(each))}", each == filter) { onChoose(each) }
        }
    }
}

/** A choice that was made somewhere else and can be let go here. */
@Composable
fun Removable(text: String, name: String, chosen: Boolean = false, onRemove: () -> Unit) = Row(
    Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onRemove).background(if (chosen) Hq.colors.ink else Hq.colors.soft).heightIn(min = 44.dp)
        .padding(start = 16.dp, end = 12.dp).semantics { contentDescription = name },
    Arrangement.spacedBy(8.dp),
    Alignment.CenterVertically,
) {
    Text(text, Modifier.widthIn(max = 240.dp).semantics { hideFromAccessibility() }, if (chosen) Hq.colors.page else Color.Unspecified, style = Type.smallStrong, maxLines = 1, overflow = TextOverflow.Ellipsis)
    Icon(Icons.X, null, Modifier.size(16.dp), if (chosen) Hq.colors.page else Hq.colors.ink)
}

@Composable
private fun SearchField(label: String, value: String, onChange: (String) -> Unit, onSearch: () -> Unit) {
    val c = Hq.colors
    val keyboard = LocalSoftwareKeyboardController.current
    BasicTextField(
        value,
        { onChange(it.take(SEARCH_MAX)) },
        Modifier.fillMaxWidth().semantics { contentDescription = label },
        textStyle = Type.body.copy(color = c.ink),
        singleLine = true,
        cursorBrush = SolidColor(c.ink),
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions {
            onSearch()
            keyboard?.hide()
        },
    ) { input ->
        Row(
            Modifier.background(c.soft, CircleShape).heightIn(min = 48.dp).padding(start = 18.dp, end = 2.dp),
            Arrangement.spacedBy(8.dp),
            Alignment.CenterVertically,
        ) {
            Icon(Icons.Search, null, Modifier.size(18.dp), c.inkSecond)
            Box(Modifier.weight(1f)) {
                if (value.isEmpty()) Text(label, Modifier.semantics { hideFromAccessibility() }, c.inkSecond, style = Type.body, maxLines = 1, overflow = TextOverflow.Ellipsis)
                input()
            }
            if (value.isNotEmpty()) {
                val clear = stringResource(R.string.clear_search)
                Box(
                    Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button) { onChange("") }.semantics { contentDescription = clear },
                    Alignment.Center,
                ) { Icon(Icons.X, null, Modifier.size(18.dp), c.inkSecond) }
            }
        }
    }
}

/** The name of an app above its first rows. */
@Composable
private fun AppLine(part: Part) {
    val nav = LocalNav.current
    Row(
        Modifier.column().padding(top = if (Hq.wide) 20.dp else 14.dp).heightIn(min = 44.dp),
        Arrangement.spacedBy(10.dp),
        Alignment.CenterVertically,
    ) {
        AppLogo(part.app.slug, 28.dp, 8.dp)
        Text(part.app.slug.title, Modifier.weight(1f).semantics { heading() }, style = Type.section)
        if (part.total > Control.PER_APP) {
            Box(
                Modifier.clip(CircleShape).clickable(role = Role.Button) { nav.app = part.app.slug }.heightIn(min = 44.dp).padding(horizontal = 8.dp),
                Alignment.Center,
            ) { Text(stringResource(R.string.see_all_count, LocalSay.current.count(part.total)), style = Type.smallStrong) }
        }
    }
}

/** An app without rows: they are on their way, or it says why not. */
@Composable
private fun Silent(part: Part, onRetry: () -> Unit) {
    val name = part.app.slug.title
    val error = part.error
    if (part.loading || error == null) {
        val loading = stringResource(R.string.loading_app, name)
        Column(Modifier.padding(top = 12.dp).semantics { contentDescription = loading }) { BoneRows() }
    } else {
        Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { Again(silenceOf(error, name) ?: whyNothingCame(error), onRetry = onRetry) }
    }
}

/** A place that has nothing to list, with the reason. */
@Composable
fun Plain(title: String, text: String, tile: @Composable () -> Unit) {
    val scroll = rememberScrollState()
    FollowScroll(remember(scroll) { { scroll.value } })
    Column(Modifier.fillMaxSize().verticalScroll(scroll), horizontalAlignment = Alignment.CenterHorizontally) {
        BarRoom()
        Message(title, text, tile)
        DockRoom()
    }
}
