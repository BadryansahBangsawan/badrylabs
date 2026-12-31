package com.badrylabs.hq.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.badrylabs.hq.HqApp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HistoryActor
import com.badrylabs.hq.api.HistoryItem
import com.badrylabs.hq.api.HistoryPage as Answer
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.data.Screens
import java.time.LocalDate
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * The names in the history are not stored on the phone, so what the server answers is shown from
 * memory and the store is only for a start without network.
 */
class HistoryModel(private val hq: HqApp, private val app: AppSlug?, private val actor: HistoryActor?) : ViewModel() {
    data class State(
        val pages: List<Answer> = emptyList(),
        val at: Long = 0,
        val refreshing: Boolean = true,
        val error: HqException? = null,
        val loadingMore: Boolean = false,
        val moreFailed: Boolean = false,
    ) {
        // A row that moved to the next page meanwhile shows once.
        val items = pages.flatMap { it.items }.distinctBy { it.id }
        val hasMore = pages.lastOrNull()?.let { it.page.toLong() * it.pageSize < it.total } == true
    }

    private val current = MutableStateFlow(State())
    val state = current.asStateFlow()
    private val filtered = app != null || actor != null
    private var running = false

    fun refresh() {
        if (running) return
        running = true
        viewModelScope.launch {
            current.update { it.copy(refreshing = true) }
            if (current.value.pages.isEmpty() && !filtered) {
                hq.repository.stored(Screens.history)?.let { stored -> current.update { it.copy(pages = listOf(stored.value), at = stored.at) } }
            }
            try {
                val fresh = if (filtered) hq.api.history(app, actor) else hq.repository.refresh(Screens.history)
                current.value = State(listOf(fresh), System.currentTimeMillis(), refreshing = false)
            } catch (e: HqException) {
                current.update { it.copy(refreshing = false, error = e) }
            }
            running = false
        }
    }

    fun more() {
        val now = current.value
        if (now.loadingMore || now.refreshing || !now.hasMore) return
        current.update { it.copy(loadingMore = true, moreFailed = false) }
        viewModelScope.launch {
            try {
                val next = hq.api.history(app, actor, page = now.pages.last().page + 1)
                // After a refresh in between this page belongs to an older list.
                current.update { if (it.pages.firstOrNull() === now.pages.first()) it.copy(pages = it.pages + next, loadingMore = false) else it.copy(loadingMore = false) }
            } catch (_: HqException) {
                current.update { it.copy(loadingMore = false, moreFailed = true) }
            }
        }
    }
}

/** `riwayat`: everything that changed, newest first, with more on scrolling. */
@Composable
fun HistoryPage(app: AppSlug?) {
    val hq = LocalHq.current
    val say = LocalSay.current
    var actor by rememberSaveable { mutableStateOf<HistoryActor?>(null) }
    val model = viewModel(key = "history:$app:$actor") { HistoryModel(hq, app, actor) }
    val state by model.state.collectAsStateWithLifecycle()
    LifecycleStartEffect(model) {
        model.refresh()
        onStopOrDispose { }
    }
    val list = rememberLazyListState()
    FollowScroll(remember(list) { { if (list.firstVisibleItemIndex > 0) HIDDEN else list.firstVisibleItemScrollOffset } })
    val days = remember(state.items) { state.items.groupBy { say.day(millis(it.at)) }.toList() }
    val today = say.day(state.at)
    val error = state.error
    val end by remember { androidx.compose.runtime.derivedStateOf { list.layoutInfo.let { it.totalItemsCount - (it.visibleItemsInfo.lastOrNull()?.index ?: 0) < 6 } } }
    LaunchedEffect(end, state.items.size, state.moreFailed) { if (end && !state.moreFailed) model.more() }

    Refreshable(rememberPull(), state.refreshing, model::refresh, ballFromTop = true) {
        LazyColumn(Modifier.fillMaxSize(), list, horizontalAlignment = Alignment.CenterHorizontally) {
            item("top", "top") {
                BarRoom()
                Top(state, app, actor, today, model::refresh) { actor = it }
            }
            for ((day, rows) in days) {
                item(day.toString(), "day") {
                    Text(
                        say.heading(day, today),
                        Modifier.column().padding(top = 14.dp).padding(vertical = 9.dp).semantics { heading() },
                        Hq.colors.inkSecond,
                        style = Type.smallStrong,
                    )
                }
                items(rows.size, { rows[it].id }, { "row" }) { Box(Modifier.column()) { HistoryRow(rows[it], it == 0) } }
            }
            item("end", "end") {
                Box(Modifier.column()) {
                    if (state.moreFailed) {
                        Again(stringResource(R.string.more_failed), onRetry = model::more)
                    } else if (state.hasMore) {
                        val name = stringResource(R.string.loading_more)
                        Column(Modifier.padding(top = 12.dp).semantics { contentDescription = name }) { BoneRows() }
                    }
                }
                DockRoom()
            }
        }
    }
}

private const val HIDDEN = 10_000

@Composable
private fun Top(state: HistoryModel.State, app: AppSlug?, actor: HistoryActor?, today: LocalDate, onRetry: () -> Unit, onFilter: (HistoryActor?) -> Unit) {
    val say = LocalSay.current
    val nav = LocalNav.current
    val error = state.error
    val filtered = app != null || actor != null
    val first = state.pages.firstOrNull()
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        if (first == null) {
            // The filters stay, so an empty or failed one is not a dead end.
            if (filtered) Row(Modifier.column().padding(top = 16.dp)) { Filters(actor, onFilter) }
            if (state.refreshing || error == null) Loading(chart = false) else LoadFailed(whyNothingCame(error), onRetry)
            return
        }
        val last = state.items.firstOrNull()
        val old: (@Composable () -> Unit)? = error?.let { { Staleness(it, state.at) } }
        if (last == null && !filtered) {
            if (old != null) Row(Modifier.column().padding(top = 20.dp)) { old() }
            Message(stringResource(R.string.no_history), stringResource(R.string.no_history_text), { Tile(Icons.History) })
            return
        }
        Hero(
            // Older servers count only the whole list.
            say.count(first.thisMonth ?: first.total),
            stringResource(if (first.thisMonth == null) R.string.no_month_count else R.string.changes_this_month),
            list = true,
            note = old ?: if (last == null || !Hq.wide) null else ({ Note(lastSaid(last, today)) }),
        )
        Row(Modifier.column().padding(top = 14.dp)) { Filters(actor, onFilter) }
        if (last == null) {
            val nothing = stringResource(
                when (actor) {
                    HistoryActor.owner -> R.string.no_history_owner
                    HistoryActor.system -> R.string.no_history_system
                    null -> R.string.no_history
                },
            )
            Message(
                if (app == null) nothing else stringResource(R.string.in_app, nothing, app.title),
                stringResource(R.string.look_at_others),
                { Tile(Icons.SearchX) },
                above = 96.dp,
            ) {
                Pill(stringResource(R.string.see_all)) {
                    onFilter(null)
                    nav.app = null
                }
            }
        }
    }
}

@Composable
private fun lastSaid(last: HistoryItem, today: LocalDate): String {
    val say = LocalSay.current
    val day = say.day(millis(last.at))
    return if (day == today) stringResource(R.string.last_at, say.clock(millis(last.at))) else stringResource(R.string.last_on, say.heading(day, today).lowerFirst())
}

@Composable
private fun Filters(actor: HistoryActor?, onFilter: (HistoryActor?) -> Unit) {
    val name = stringResource(R.string.filter_history)
    Row(Modifier.horizontalScroll(rememberScrollState()).selectableGroup().semantics { contentDescription = name }, Arrangement.spacedBy(8.dp)) {
        Chip(stringResource(R.string.all), actor == null) { onFilter(null) }
        Chip(stringResource(R.string.by_you), actor == HistoryActor.owner) { onFilter(HistoryActor.owner) }
        Chip(stringResource(R.string.by_system), actor == HistoryActor.system) { onFilter(HistoryActor.system) }
    }
}

@Composable
private fun HistoryRow(item: HistoryItem, first: Boolean) = Column {
    val facts = listOfNotNull(
        stringResource(if (item.actor == HistoryActor.owner) R.string.by_you else R.string.by_system),
        item.app?.title,
    )
    ListRow(first, height = if (Hq.wide) 72.dp else 66.dp) {
        val unsure = item.result == HistoryItem.Result.pending
        val look = if (unsure) Look.Unsure else if (isTrouble(item)) Look.Danger else Look.Plain
        RowIcon(if (unsure) Icons.CircleQuestionMark else actionOf(item.action)?.icon ?: Icons.History, look)
        RowText(sentenceOf(item), facts.joinToString(" · "))
        if (item.app != null && Hq.wide) AppLogo(item.app, 28.dp, 8.dp)
        Quiet(LocalSay.current.clock(millis(item.at)))
    }
}
