package com.badrylabs.hq.control

import android.os.Bundle
import android.os.Parcel
import androidx.lifecycle.SavedStateHandle
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.api
import com.badrylabs.hq.api.error
import com.badrylabs.hq.api.json
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.request.HttpResponseData
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

private const val OK = """{"ok":true,"recipients":null}"""

@RunWith(RobolectricTestRunner::class)
class ActionModelTest {
    @get:Rule val main = MainThread()

    private val answers = ArrayDeque<suspend MockRequestHandleScope.() -> HttpResponseData>()
    private val server = FakeServer { answers.removeFirst()() }
    private val saved = SavedStateHandle()
    private val model = ActionModel(Control(api(server)), saved)
    private val freeze = Ask.Do(OpsAppSlug.catatkerja, Deed.Freeze, "org_1", "Toko Contoh", employees = 6)
    private val keys get() = server.requests.map { it.headers["Idempotency-Key"] }

    private fun refuses(status: Int, code: String, field: String? = null, vararg extra: Pair<String, String>) {
        answers += { json(error(code, field = field), status, *extra) }
    }

    private fun send(model: ActionModel = this.model, code: String = "123456") {
        main.run {
            model.typeName("Toko Contoh")
            model.typeCode(code)
            model.submit(online = true)
        }
        main.until("an answer") { !model.busy }
    }

    /** What a new process gets: the bytes the system kept. */
    private fun reborn(): ActionModel {
        val bytes = Parcel.obtain().run {
            writeBundle(Bundle().apply { putString("sheet", saved.get<String>("sheet")) })
            marshall().also { recycle() }
        }
        val bundle = Parcel.obtain().run {
            unmarshall(bytes, 0, bytes.size)
            setDataPosition(0)
            readBundle(javaClass.classLoader)!!.also { recycle() }
        }
        return ActionModel(Control(api(server)), SavedStateHandle.createHandle(bundle, null))
    }

    @Test
    fun `a double tap sends once`() {
        val gate = CompletableDeferred<Unit>()
        answers += { gate.await(); json(OK) }
        main.run {
            model.open(freeze)
            model.typeName("Toko Contoh")
            model.typeCode("123456")
            model.submit(online = true)
            model.submit(online = true)
            model.retry(online = true)
            // It cannot be closed over a request that is on its way either.
            model.close()
            assertNotNull(model.sheet)
        }
        gate.complete(Unit)
        main.until("done") { model.done != null }
        assertEquals(1, server.requests.size)
        assertNull(model.sheet)
        assertNull(saved.get<String>("sheet"))
    }

    @Test
    fun `nothing goes without the name and the whole code`() {
        main.run {
            model.open(freeze)
            model.typeName("Toko contoh")
            model.typeCode("123456")
            model.submit(online = true)
            assertTrue(model.checked)
            model.typeName(" Toko Contoh ")
            assertFalse(model.checked)
            model.typeCode("12345")
            model.submit(online = true)
            assertFalse(model.busy)
        }
        assertEquals(0, server.requests.size)
    }

    @Test
    fun `limits start with those of now and go out as they were typed`() {
        val limits = Ask.Do(OpsAppSlug.catatkerja, Deed.Limits, "org_1", "Toko Contoh", limits = OpsOrganizationDetail.Limits(10, 3))
        main.run {
            model.open(limits)
            assertEquals(TypedLimits("10", "3"), model.sheet!!.limits)
            model.typeCode("123456")
            for (wrong in listOf("", "0", "100001")) {
                model.typeLimits(TypedLimits(wrong, "3"))
                model.submit(online = true)
                assertTrue(wrong, model.checked)
                assertFalse(wrong, model.busy)
            }
            // A pasted number leaves its dots and letters behind.
            model.typeLimits(TypedLimits("1.250 orang", "4"))
            assertFalse(model.checked)
            assertEquals("1250", model.sheet!!.limits!!.employees)
        }
        assertEquals(0, server.requests.size)
        // What was typed is there again in a new process.
        assertEquals(TypedLimits("1250", "4"), reborn().sheet!!.limits)
        answers += { throw IOException("gone") }
        answers += { json(OK) }
        main.run { model.submit(online = true) }
        main.until("an answer") { !model.busy }
        main.run { model.retry(online = true) }
        main.until("done") { model.done != null }
        assertEquals(1, keys.toSet().size)
        val body = server.bodies.toSet().single()
        assertTrue(body, """"action":"organization.setLimits","organizationId":"org_1","employeeLimit":1250,"branchLimit":4""" in body)
    }

    /** hq answers 409 to a key it has seen with other limits, however often it is asked. */
    @Test
    fun `other limits after a lost answer go out under a key of their own`() {
        answers += { throw IOException("gone") }
        refuses(403, "totp_required", "totp")
        answers += { json(OK) }
        main.run {
            model.open(Ask.Do(OpsAppSlug.catatkerja, Deed.Limits, "org_1", "Toko Contoh", limits = OpsOrganizationDetail.Limits(10, 3)))
            model.typeLimits(TypedLimits("25", "8"))
        }
        send()
        assertTrue(model.unknown)
        main.run { model.retry(online = true) }
        main.until("the code refused") { !model.busy }
        main.run { model.typeLimits(TypedLimits("30", "8")) }
        send()
        assertNotNull(model.done)
        assertEquals(keys[0], keys[1])
        assertEquals(2, keys.toSet().size)
    }

    @Test
    fun `a lost answer and a silent app are tried again with the same key and body`() {
        answers += { throw IOException("gone") }
        refuses(503, "app_unavailable")
        refuses(409, "conflict", "Idempotency-Key")
        answers += { json("<html>") }
        answers += { json(OK) }
        main.run { model.open(freeze) }
        send()
        repeat(4) {
            assertTrue("try $it", model.unknown)
            main.run { model.retry(online = true) }
            main.until("an answer") { !model.busy }
        }
        assertNotNull(model.done)
        assertEquals(5, server.requests.size)
        assertEquals(1, keys.toSet().size)
        assertEquals(1, server.bodies.toSet().size)
    }

    @Test
    fun `a wrong code keeps the key and the name and asks for another code`() {
        refuses(403, "totp_required", "totp")
        answers += { json(OK) }
        main.run { model.open(freeze) }
        send()
        assertFalse(model.unknown)
        assertEquals("", model.code)
        assertEquals("Toko Contoh", model.sheet!!.name)
        send(code = "654321")
        assertNotNull(model.done)
        assertEquals(1, keys.toSet().size)
        assertNotEquals(server.bodies[0], server.bodies[1])
    }

    @Test
    fun `each opened sheet has a key of its own`() {
        repeat(2) { answers += { json(OK) } }
        repeat(2) {
            main.run { model.open(freeze) }
            send()
        }
        assertEquals(2, keys.toSet().size)
    }

    @Test
    fun `without a connection nothing leaves and nothing is unknown`() {
        main.run {
            model.open(freeze)
            model.typeName("Toko Contoh")
            model.typeCode("123456")
            model.submit(online = false)
        }
        assertTrue(model.offline)
        assertFalse(model.unknown)
        assertNull(model.sheet!!.sent)
        assertEquals(0, server.requests.size)
    }

    @Test
    fun `a new process goes on with the same sheet, key and typed name`() {
        answers += { json(OK) }
        main.run {
            model.open(freeze)
            model.typeName("Toko Con")
        }
        val next = reborn()
        assertEquals(model.sheet, next.sheet)
        assertFalse(next.unknown)
        send(next)
        assertEquals(listOf(model.sheet!!.key), keys)
    }

    @Test
    fun `a process that ended before the answer says so and repeats the same request`() {
        val never = CompletableDeferred<Unit>()
        answers += { never.await(); json(OK) }
        answers += { json(OK) }
        main.run {
            model.open(freeze)
            model.typeName("Toko Contoh")
            model.typeCode("123456")
            model.submit(online = true)
        }
        main.until("sent") { server.bodies.size == 1 }
        val next = reborn()
        assertTrue(next.unknown)
        main.run { next.retry(online = true) }
        main.until("done") { next.done != null }
        assertEquals(1, keys.toSet().size)
        assertEquals(1, server.bodies.toSet().size)
        never.complete(Unit)
    }

    @Test
    fun `an open end is remembered until it is known`() {
        val open = mutableListOf<String?>()
        val words = Ask.Announce("Halo", "Isi", OpsAction.Audience.all, null, null, 6)
        answers += { throw IOException("gone") }
        refuses(403, "totp_required", "totp")
        answers += { json("""{"ok":true,"recipients":6}""") }
        main.run {
            model.onKey = { _, key -> open += key }
            model.open(words)
            model.typeCode("123456")
            model.submit(online = true)
        }
        main.until("an answer") { !model.busy }
        val key = model.sheet!!.key
        assertEquals(key, open.last())
        main.run { model.retry(online = true) }
        main.until("an answer") { !model.busy }
        // The code was refused, which says nothing about the first try.
        assertEquals(key, open.last())
        // Closed, and the same words sent once more later.
        main.run {
            model.close()
            model.open(words, open.last())
            model.typeCode("222222")
            model.submit(online = true)
        }
        main.until("done") { model.done != null }
        assertNull(open.last())
        assertEquals(6L, model.done!!.recipients)
        assertEquals(setOf(key), keys.toSet())
    }

    @Test
    fun `only an answer of the app itself is final`() {
        fun final(status: Int, code: String, field: String? = null, vararg extra: Pair<String, String>): Boolean {
            refuses(status, code, field, *extra)
            main.run { model.open(freeze) }
            send()
            val error = model.error!!
            main.run { model.close() }
            return isFinal(error)
        }
        assertTrue(final(404, "not_found"))
        assertTrue(final(409, "conflict"))
        assertTrue(final(422, "invalid_request"))
        assertTrue(final(429, "rate_limited"))
        assertTrue(final(403, "forbidden"))
        assertFalse(final(429, "rate_limited", "totp", "Retry-After" to "60"))
        assertFalse(final(403, "totp_required", "totp"))
        assertFalse(final(400, "invalid_request", "confirmName"))
        assertFalse(final(503, "app_unavailable"))
    }
}
