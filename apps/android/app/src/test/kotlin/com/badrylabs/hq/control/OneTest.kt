package com.badrylabs.hq.control

import com.badrylabs.hq.api.ActionRequest
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.api
import com.badrylabs.hq.api.error
import com.badrylabs.hq.api.json
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.request.HttpRequestData
import io.ktor.client.request.HttpResponseData
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

private const val DONE = """{"ok":true,"recipients":null}"""

class OneTest {
    @get:Rule val main = MainThread()

    private var answer: suspend MockRequestHandleScope.(HttpRequestData) -> HttpResponseData = { json(business()) }
    private val server = FakeServer { answer(it) }
    private val control = Control(api(server))
    private val paths get() = server.requests.map { it.url.encodedPath }

    private fun business(employees: Int = 10) =
        """{"id":"org_1","name":"Toko Contoh","ownerName":"Rina","employees":6,"branches":2,"status":"active","createdAt":"2026-08-12T03:00:00Z",
           "lastActiveAt":null,"activity":[],"limits":{"employees":$employees,"branches":3},"sections":[],"setup":[],"storageBytes":null,"notes":[]}"""

    private fun page(page: Int) =
        """{"items":[{"id":"e$page","at":"2026-12-29T03:00:00Z","actorName":"Rina","label":"Mengubah pengaturan"}],"page":$page,"pageSize":20,"total":45}"""

    private fun one() = main.run { One(control, OpsAppSlug.catatkerja, Shelf.Businesses, "org_1") }
    private fun One.now() = main.run { state.value }

    @Test
    fun `a business comes with everything about it in one request`() {
        val one = one()
        main.until("the details") { one.state.value.detail != null }
        assertEquals("Toko Contoh", one.now().row?.name)
        assertEquals(10L, one.now().detail?.limits?.employees)
        assertEquals(listOf("/api/v1/apps/catatkerja/organizations/org_1"), paths)
        // The panel and the announcement find it again without asking.
        assertEquals(one.now().row, control.seen(OpsAppSlug.catatkerja, "org_1"))
    }

    @Test
    fun `a business that is gone says so, and one that does not answer can be asked again`() {
        answer = { json(error("app_unavailable"), 503) }
        val one = one()
        main.until("the failure") { one.state.value.error != null }
        assertTrue(!one.now().gone)
        answer = { json(error("not_found"), 404) }
        main.run { one.load() }
        main.until("gone") { one.state.value.gone }
        assertNull(one.now().row)
    }

    @Test
    fun `a failed refresh keeps what is there`() {
        val one = one()
        main.until("the details") { one.state.value.detail != null }
        answer = { json(error("app_unavailable"), 503) }
        main.run { one.load() }
        main.until("the failure") { one.state.value.error != null }
        assertNotNull(one.now().detail)
    }

    @Test
    fun `new limits and a freeze show before the app is asked again`() {
        val one = one()
        main.until("the details") { one.state.value.detail != null }
        val gate = CompletableDeferred<Unit>()
        answer = {
            if (it.url.encodedPath.endsWith("actions")) json(DONE) else {
                gate.await()
                json(business(employees = 25))
            }
        }
        runBlocking { control.run(OpsAppSlug.catatkerja, ActionRequest(OpsAction.SetLimits("org_1", 25, 4), "123456"), "k") }
        main.until("the new limits") { one.state.value.detail?.limits?.employees == 25L }
        assertEquals(4L, one.now().detail?.limits?.branches)
        runBlocking { control.run(OpsAppSlug.catatkerja, ActionRequest(OpsAction.FreezeOrganization("org_1"), "123457"), "k2") }
        main.until("frozen") { (one.state.value.row as OpsOrganization).status == OpsOrganization.Status.frozen }
        gate.complete(Unit)
    }

    @Test
    fun `the history shows the page that was asked for last`() {
        val slow = CompletableDeferred<Unit>()
        answer = {
            val page = it.url.parameters["page"]!!.toInt()
            if (page == 2) slow.await()
            json(page(page))
        }
        val events = main.run { Events(control, OpsAppSlug.catatkerja, "org_1") }
        main.until("the first page") { events.state.value.answer != null }
        assertEquals("/api/v1/apps/catatkerja/organizations/org_1/events", paths.single())
        main.run { events.turn(2) }
        main.until("the second is asked") { server.requests.size == 2 }
        // The page before it stays until the next one is there.
        assertEquals(1, main.run { events.state.value.answer?.page })
        main.run { events.turn(3) }
        main.until("the third page") { events.state.value.answer?.page == 3 }
        slow.complete(Unit)
        Thread.sleep(100)
        assertEquals("e3", main.run { events.state.value.answer!!.items.single().id })
    }
}
