package com.badrylabs.hq.control

import com.badrylabs.hq.api.ActionRequest
import com.badrylabs.hq.api.ErrorCode
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsActionResult
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsEventsPage
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.OpsRow
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/**
 * The people and businesses of the apps. In memory only: a name or an email here never reaches the
 * store, a log or the text of an exception, so there is no list without a connection.
 */
class Control(private val api: HqApi) {
    /** An action that was sent. [done] is false when nobody knows, or when it was refused. */
    class Outcome(val app: OpsAppSlug, val action: OpsAction, val done: Boolean)

    private val told = MutableSharedFlow<Outcome>(extraBufferCapacity = 16)

    /** What is on screen follows these. */
    val outcomes = told.asSharedFlow()

    /** The rows a list has shown, so that a detail opens at once. */
    private val seen = ConcurrentHashMap<Pair<OpsAppSlug, String>, OpsRow>()

    fun seen(app: OpsAppSlug, id: String): OpsRow? = seen[app to id]

    fun forget() = seen.clear()

    suspend fun rows(app: OpsAppSlug, shelf: Shelf, question: Question = Question(), business: String? = null, page: Int = 1, pageSize: Int = PAGE): RowsPage {
        val text = question.text.ifEmpty { null }
        val filter = question.filter.wire.takeIf { question.filter != Filter.All }
        val answer = when (shelf) {
            Shelf.People -> api.accounts(app, text, filter, business, page, pageSize).rows()
            Shelf.Businesses -> api.organizations(app, text, filter, page, pageSize).rows()
        }
        for (row in answer.items) seen[app to row.id] = row
        return answer
    }

    /** Everything about one business. `null`: it is gone. */
    suspend fun business(app: OpsAppSlug, id: String): OpsOrganizationDetail? = try {
        api.organization(app, id).also { seen[app to id] = it.row() }
    } catch (e: HqException.Refused) {
        if (e.code != ErrorCode.not_found) throw e
        seen.remove(app to id)
        null
    }

    suspend fun events(app: OpsAppSlug, id: String, page: Int): OpsEventsPage = api.organizationEvents(app, id, page, PAGE)

    /**
     * One person by their id. The API has no read of one, so they are looked for by their name when
     * that is known, and else through the whole list. `null`: they are gone.
     */
    suspend fun person(app: OpsAppSlug, id: String): OpsRow? {
        val name = seen(app, id)?.name?.trim()?.take(SEARCH_MAX)
        if (!name.isNullOrEmpty()) {
            rows(app, Shelf.People, Question(text = name), pageSize = MOST).items.find { it.id == id }?.let { return it }
        }
        var page = 1
        while (true) {
            val answer = rows(app, Shelf.People, page = page++, pageSize = MOST)
            answer.items.find { it.id == id }?.let { return it }
            if (!answer.hasMore) break
        }
        seen.remove(app to id)
        return null
    }

    /** Sent once. Whoever asks again does it with the same [key] and the same [request]. */
    suspend fun run(app: OpsAppSlug, request: ActionRequest, key: String): OpsActionResult {
        try {
            val result = api.runAction(app, request, key)
            for (row in seen.values) if (row.after(request.action) == null) seen.remove(app to row.id)
            told.tryEmit(Outcome(app, request.action, done = true))
            return result
        } catch (e: HqException) {
            // It may have been done, and a refusal says that the list is not the current one.
            told.tryEmit(Outcome(app, request.action, done = false))
            throw e
        }
    }

    companion object {
        const val PAGE = 20

        /** Per app when two of them are on one screen. */
        const val PER_APP = 5

        /** The largest page the contract allows. */
        const val MOST = 100
    }
}

/** Nobody knows whether it was done: no answer, a broken one, or the same request still running. */
fun isUnknown(error: HqException) =
    error !is HqException.Refused || error.status >= 500 || (error.status == 409 && error.field == "Idempotency-Key")
