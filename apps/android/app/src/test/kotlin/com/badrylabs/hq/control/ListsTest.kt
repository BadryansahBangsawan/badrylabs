package com.badrylabs.hq.control

import com.badrylabs.hq.api.ActionRequest
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.api
import com.badrylabs.hq.api.error
import com.badrylabs.hq.api.json
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.request.HttpRequestData
import io.ktor.client.request.HttpResponseData
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class ListsTest {
    @get:Rule val main = MainThread()

    private var people = 45
    private var answer: suspend MockRequestHandleScope.(HttpRequestData) -> HttpResponseData = { page(it) }
    private val server = FakeServer { answer(it) }
    private val control = Control(api(server))

    private fun row(id: Int) =
        """{"id":"u$id","name":"Orang $id","email":null,"role":"user","organizationId":null,"organizationName":null,"status":"active","createdAt":"2026-08-12T03:00:00Z","lastSignInAt":null,"devices":0}"""

    private fun MockRequestHandleScope.page(request: HttpRequestData, all: List<Int> = (1..people).toList()): HttpResponseData {
        val page = request.url.parameters["page"]!!.toInt()
        val size = request.url.parameters["pageSize"]!!.toInt()
        val rows = all.drop((page - 1) * size).take(size).joinToString(",", transform = ::row)
        return json("""{"items":[$rows],"page":$page,"pageSize":$size,"total":${all.size},"counts":{"all":${all.size},"active":${all.size},"never":0,"disabled":0}}""")
    }

    private fun Lists.part(app: OpsAppSlug) = parts.value.first { it.app == app }
    private fun lists(vararg apps: OpsAppSlug) = main.run { Lists(control, apps.toList(), Shelf.People, null) }
    private fun Lists.settled() = main.until("settled") { parts.value.none { it.loading || it.loadingMore } }

    @Test
    fun `an older answer never replaces a newer one`() {
        val slow = CompletableDeferred<Unit>()
        answer = {
            if (it.url.parameters["q"] == "a") {
                slow.await()
                page(it, listOf(1))
            } else {
                page(it, listOf(2))
            }
        }
        val lists = lists(OpsAppSlug.catatkerja)
        main.run { lists.ask(Question(text = "a")) }
        main.until("the first is asked") { server.requests.size == 1 }
        main.run { lists.ask(Question(text = "ab")) }
        lists.settled()
        slow.complete(Unit)
        Thread.sleep(100)
        assertEquals(listOf("u2"), main.run { lists.part(OpsAppSlug.catatkerja).items.map { it.id } })
    }

    @Test
    fun `an app that fails leaves the other as it is`() {
        answer = { if ("catatsaldo" in it.url.encodedPath) json(error("app_unavailable"), 503) else page(it) }
        val lists = lists(OpsAppSlug.catatkerja, OpsAppSlug.catatsaldo)
        main.run { lists.ask(Question()) }
        lists.settled()
        assertEquals(Control.PER_APP, lists.part(OpsAppSlug.catatkerja).items.size)
        assertNull(lists.part(OpsAppSlug.catatkerja).error)
        assertNotNull(lists.part(OpsAppSlug.catatsaldo).error)
        assertFalse(lists.part(OpsAppSlug.catatsaldo).loaded)
    }

    @Test
    fun `pages follow each other, and a refresh keeps all of them`() {
        val lists = lists(OpsAppSlug.catatkerja)
        main.run { lists.ask(Question()) }
        lists.settled()
        // Asked twice while scrolling, sent once.
        main.run { lists.more(OpsAppSlug.catatkerja); lists.more(OpsAppSlug.catatkerja) }
        lists.settled()
        main.run { lists.more(OpsAppSlug.catatkerja) }
        lists.settled()
        assertEquals(listOf("1", "2", "3"), server.requests.map { it.url.parameters["page"] })
        assertFalse(lists.part(OpsAppSlug.catatkerja).hasMore)
        main.run { lists.more(OpsAppSlug.catatkerja) }
        assertEquals(3, server.requests.size)
        main.run { lists.refresh() }
        lists.settled()
        assertEquals((1..45).map { "u$it" }, lists.part(OpsAppSlug.catatkerja).items.map { it.id })
        assertEquals(4, server.requests.size)
    }

    @Test
    fun `a deleted person is gone at once, before the list is asked again`() {
        val lists = lists(OpsAppSlug.catatkerja)
        main.run { lists.ask(Question()) }
        lists.settled()
        answer = { json("""{"ok":true,"recipients":null}""") }
        runBlocking { control.run(OpsAppSlug.catatkerja, ActionRequest(OpsAction.DeleteAccount("u3"), "123456"), "k") }
        main.until("gone") { lists.part(OpsAppSlug.catatkerja).items.none { it.id == "u3" } }
        assertEquals(44, lists.part(OpsAppSlug.catatkerja).total)
        assertNull(control.seen(OpsAppSlug.catatkerja, "u3"))
        // Nobody looks at it, so it waits with asking.
        assertEquals(2, server.requests.size)
        answer = { page(it) }
        main.run { lists.watch() }
        main.until("asked") { server.requests.size == 3 }
    }

    @Test
    fun `one person is found on a later page, and somebody who is gone is not`() {
        people = 230
        assertNotNull(runBlocking { control.find(OpsAppSlug.catatkerja, Shelf.People, "u215") })
        assertEquals(3, server.requests.size)
        assertNull(runBlocking { control.find(OpsAppSlug.catatkerja, Shelf.People, "u999") })
        assertTrue(server.requests.size == 6)
    }
}
