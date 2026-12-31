package com.badrylabs.hq.control

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsEventsPage
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.OpsRow
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The rows of one app, and what went wrong with it. */
data class Part(
    val app: OpsAppSlug,
    val items: List<OpsRow> = emptyList(),
    /** `null` until the first answer. */
    val counts: Map<Filter, Long>? = null,
    val total: Long = 0,
    /** Rows the server has given, so where the next page starts. */
    val asked: Int = 0,
    val at: Long = 0,
    val loading: Boolean = true,
    /** The rows still answer the question before this one. */
    val older: Boolean = false,
    val error: HqException? = null,
    val loadingMore: Boolean = false,
    val moreFailed: Boolean = false,
) {
    val loaded get() = counts != null
    val hasMore get() = asked < total
}

/** One list per app, side by side. What goes wrong with one never touches the other. */
class Lists(private val control: Control, apps: List<OpsAppSlug>, private val shelf: Shelf, private val business: String?) : ViewModel() {
    private val current = MutableStateFlow(apps.map(::Part))
    val parts = current.asStateFlow()

    /** With two apps on one screen each shows its first rows only. */
    val alone = apps.size == 1
    private var question: Question? = null
    private val jobs = mutableMapOf<OpsAppSlug, Job>()
    private var watched = false
    private val changed = mutableSetOf<OpsAppSlug>()

    init {
        viewModelScope.launch {
            control.outcomes.collect { outcome ->
                if (current.value.none { it.app == outcome.app }) return@collect
                if (outcome.done) {
                    change(outcome.app) { part ->
                        val items = part.items.mapNotNull { it.after(outcome.action) }
                        part.copy(items = items, total = part.total - (part.items.size - items.size))
                    }
                }
                if (watched) load(outcome.app) else changed += outcome.app
            }
        }
    }

    private fun change(app: OpsAppSlug, change: (Part) -> Part) = current.update { parts -> parts.map { if (it.app == app) change(it) else it } }

    private fun part(app: OpsAppSlug) = current.value.first { it.app == app }

    /** Somebody looks at it again: what is old or was changed is asked once more. */
    fun watch() {
        watched = true
        if (question == null) return
        for (part in current.value) {
            if (part.app in changed || part.error != null || System.currentTimeMillis() - part.at > STALE_MS) load(part.app)
        }
    }

    fun leave() {
        watched = false
    }

    fun ask(next: Question) {
        if (next == question) return
        val first = question == null
        question = next
        for (part in current.value) {
            change(part.app) { it.copy(older = !first && it.loaded) }
            load(part.app)
        }
    }

    fun refresh() = current.value.forEach { load(it.app) }

    fun load(app: OpsAppSlug) {
        val asked = question ?: return
        changed -= app
        // The answer to an earlier question is not waited for, so it cannot replace this one.
        jobs[app]?.cancel()
        change(app) { it.copy(loading = true, loadingMore = false, moreFailed = false) }
        // As many as are on screen, so nobody is thrown back to the top.
        val wanted = part(app).let { if (it.older || !alone) 0 else it.asked }
        jobs[app] = viewModelScope.launch {
            try {
                val size = if (!alone) Control.PER_APP else if (wanted > Control.PAGE) Control.MOST else Control.PAGE
                val pages = mutableListOf(control.rows(app, shelf, asked, business, 1, size))
                while (pages.last().hasMore && pages.size * size < wanted) pages += control.rows(app, shelf, asked, business, pages.size + 1, size)
                val last = pages.last()
                change(app) {
                    Part(app, merge(pages.flatMap { page -> page.items }), last.counts, last.total, pages.size * size, System.currentTimeMillis(), loading = false)
                }
            } catch (e: HqException) {
                change(app) { it.copy(loading = false, error = e) }
            }
        }
    }

    fun more(app: OpsAppSlug) {
        val asked = question ?: return
        val part = part(app)
        if (!alone || part.loading || part.loadingMore || !part.hasMore) return
        change(app) { it.copy(loadingMore = true, moreFailed = false) }
        jobs[app] = viewModelScope.launch {
            try {
                val next = control.rows(app, shelf, asked, business, part.asked / Control.PAGE + 1)
                change(app) {
                    it.copy(items = merge(it.items + next.items), counts = next.counts, total = next.total, asked = it.asked + Control.PAGE, loadingMore = false)
                }
            } catch (_: HqException) {
                change(app) { it.copy(loadingMore = false, moreFailed = true) }
            }
        }
    }

    /** A row that moved to the next page meanwhile shows once. */
    private fun merge(rows: List<OpsRow>) = rows.distinctBy { it.id }

    private companion object {
        const val STALE_MS = 30_000L
    }
}

/**
 * One person or business. What a list knows of a business shows at once; everything else about it
 * comes with a read of its own.
 */
class One(private val control: Control, private val app: OpsAppSlug, private val shelf: Shelf, private val id: String) : ViewModel() {
    data class State(
        val row: OpsRow?,
        /** Of a business only. */
        val detail: OpsOrganizationDetail? = null,
        val gone: Boolean = false,
        val error: HqException? = null,
    )

    private val current = MutableStateFlow(State(control.seen(app, id)))
    val state = current.asStateFlow()
    private var job: Job? = null

    init {
        if (shelf == Shelf.Businesses || current.value.row == null) load()
        viewModelScope.launch {
            control.outcomes.collect { outcome ->
                if (outcome.app != app) return@collect
                if (outcome.done) {
                    // A deleted row stays under the panel until that closes.
                    val next = current.value.row?.let { it.after(outcome.action) ?: return@collect }
                    current.update { it.copy(row = next, detail = it.detail?.after(outcome.action)) }
                }
                load()
            }
        }
    }

    fun load() {
        job?.cancel()
        current.update { it.copy(error = null) }
        job = viewModelScope.launch {
            current.value = try {
                if (shelf == Shelf.Businesses) {
                    val detail = control.business(app, id)
                    State(detail?.row(), detail, gone = detail == null)
                } else {
                    val row = control.person(app, id)
                    State(row, gone = row == null)
                }
            } catch (e: HqException) {
                current.value.copy(error = e)
            }
        }
    }
}

private fun OpsOrganizationDetail.after(action: OpsAction) =
    if (action is OpsAction.SetLimits && action.organizationId == id) copy(limits = OpsOrganizationDetail.Limits(action.employeeLimit, action.branchLimit)) else this

/** What happened in one business, a page at a time. */
class Events(private val control: Control, private val app: OpsAppSlug, private val id: String) : ViewModel() {
    data class State(
        /** The one that is asked for; [answer] may still be the one before it. */
        val page: Int = 1,
        val answer: OpsEventsPage? = null,
        val at: Long = 0,
        val loading: Boolean = true,
        val error: HqException? = null,
    )

    private val current = MutableStateFlow(State())
    val state = current.asStateFlow()
    private var job: Job? = null

    init {
        load()
        viewModelScope.launch { control.outcomes.collect { if (it.app == app) load() } }
    }

    fun turn(page: Int) {
        current.update { it.copy(page = page) }
        load()
    }

    fun load() {
        // The answer for an earlier page is not waited for, so it cannot replace this one.
        job?.cancel()
        current.update { it.copy(loading = true, error = null) }
        job = viewModelScope.launch {
            val page = current.value.page
            current.value = try {
                State(page, control.events(app, id, page), System.currentTimeMillis(), loading = false)
            } catch (e: HqException) {
                current.value.copy(loading = false, error = e)
            }
        }
    }
}
