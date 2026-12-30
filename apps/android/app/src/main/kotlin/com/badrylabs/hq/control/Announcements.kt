package com.badrylabs.hq.control

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.badrylabs.hq.api.HistoryItem
import com.badrylabs.hq.api.HistoryPage
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.OpsAction
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** The announcement being written, how many it reaches, and what was sent before. */
class Announcements(private val api: HqApi, private val control: Control, private val drafts: Drafts, private val business: String?) : ViewModel() {
    var draft by mutableStateOf(drafts.read(business))
        private set

    data class Reach(val people: Long? = null, val at: Long = 0, val loading: Boolean = true, val error: HqException? = null)

    var reach by mutableStateOf(Reach())
        private set

    data class Earlier(val pages: List<HistoryPage> = emptyList(), val loading: Boolean = true, val error: HqException? = null) {
        // A new one on top moves the others to the next page.
        val items: List<HistoryItem> = pages.flatMap { it.items }.distinctBy { it.id }
        val hasMore = pages.lastOrNull()?.let { it.page.toLong() * it.pageSize < it.total } == true
    }

    var earlier by mutableStateOf(Earlier())
        private set

    var businessName by mutableStateOf(business?.let { control.seen(WORKPLACE, it)?.name })
        private set

    private var audience: OpsAction.Audience? = null
    private var counting: Job? = null
    private var listing: Job? = null
    private var naming: Job? = null

    init {
        viewModelScope.launch {
            control.outcomes.collect { if (it.action is OpsAction.SendAnnouncement) list() }
        }
    }

    /** Other words are another announcement, with a key of its own. */
    fun write(title: String, body: String) = keep(Draft(title, body))

    /** The key of a try whose end is not known; null once it is. */
    fun remember(sentTo: OpsAction.Audience, key: String?) = keep(draft.copy(sent = key?.let { Draft.Sent(it, sentTo) }))

    fun sent() = keep(Draft())

    private fun keep(next: Draft) {
        draft = next
        drafts.keep(business, next)
    }

    fun count(next: OpsAction.Audience) {
        if (next != audience) reach = Reach()
        audience = next
        counting?.cancel()
        reach = reach.copy(loading = true)
        counting = viewModelScope.launch {
            reach = try {
                Reach(api.audience(WORKPLACE, next, business).recipients, System.currentTimeMillis(), loading = false)
            } catch (e: HqException) {
                reach.copy(loading = false, error = e)
            }
        }
        if (business != null && businessName == null && naming?.isActive != true) {
            naming = viewModelScope.launch {
                businessName = try {
                    control.find(WORKPLACE, Shelf.Businesses, business)?.name
                } catch (_: HqException) {
                    null
                }
            }
        }
    }

    fun list(more: Boolean = false) {
        if (more && (earlier.loading || !earlier.hasMore)) return
        listing?.cancel()
        earlier = earlier.copy(loading = true)
        listing = viewModelScope.launch {
            try {
                val page = api.history(WORKPLACE.slug, action = "announcement.send", page = if (more) earlier.pages.last().page + 1 else 1, pageSize = 5)
                earlier = Earlier(if (more) earlier.pages + page else listOf(page), loading = false)
            } catch (e: HqException) {
                earlier = earlier.copy(loading = false, error = e)
            }
        }
    }
}
