package com.badrylabs.hq.api

import io.ktor.client.plugins.HttpTimeoutCapability
import io.ktor.http.HttpHeaders
import java.io.IOException
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

inline fun <reified E : Throwable> thrownBy(block: () -> Unit): E {
    try {
        block()
    } catch (e: Throwable) {
        if (e is E) return e
        throw e
    }
    throw AssertionError("nothing was thrown")
}

class HqApiTest {
    @Test
    fun `a call goes to the base address with the token and who is asking`() = runTest {
        val server = FakeServer { json(ALERTS) }
        api(server).alerts()
        val request = server.requests.single()
        assertEquals("https://hq.test/api/v1/alerts", request.url.toString())
        assertEquals("Bearer tok", request.headers[HttpHeaders.Authorization])
        assertEquals("test-agent", request.headers[HttpHeaders.UserAgent])
        assertEquals("7", request.headers["X-App-Version"])
        assertNull(request.headers["Idempotency-Key"])
        assertNull(request.headers[HttpHeaders.Cookie])
    }

    @Test
    fun `path values are encoded and empty query values left out`() = runTest {
        val server = FakeServer { json(error("not_found"), 404) }
        thrownBy<HqException.Refused> { api(server).story("a/b?c") }
        thrownBy<HqException.Refused> { api(server).stories(StoryState.NEW) }
        assertEquals("/api/v1/stories/a%2Fb%3Fc", server.requests[0].url.encodedPath)
        assertEquals("state=new&page=1&pageSize=20", server.requests[1].url.encodedQuery)
    }

    @Test
    fun `the one error shape arrives as it is`() = runTest {
        val server = FakeServer {
            json(error("rate_limited", "Terlalu sering.", "totp"), 429, "Retry-After" to "900")
        }
        val refused = thrownBy<HqException.Refused> { api(server).alerts() }
        assertEquals(429, refused.status)
        assertEquals(ErrorCode.rate_limited, refused.code)
        assertEquals("Terlalu sering.", refused.message)
        assertEquals("totp", refused.field)
        assertEquals(900, refused.retryAfterSeconds)
        assertEquals(1, server.requests.size)
    }

    @Test
    fun `a read is tried once more, after a lost network and after a broken server`() = runTest {
        var calls = 0
        val lost = FakeServer { if (calls++ == 0) throw IOException("gone") else json(ALERTS) }
        api(lost).alerts()
        assertEquals(2, lost.requests.size)

        val broken = FakeServer { json("<html>", 502) }
        val refused = thrownBy<HqException.Refused> { api(broken).alerts() }
        assertNull(refused.code)
        assertEquals(2, broken.requests.size)
    }

    @Test
    fun `a write is sent once and carries an idempotency key`() = runTest {
        val server = FakeServer { throw IOException("gone") }
        thrownBy<HqException.Unreachable> { api(server).publishSite() }
        thrownBy<HqException.Unreachable> { api(server).publishSite() }
        assertEquals(2, server.requests.size)
        val keys = server.requests.map { it.headers["Idempotency-Key"]!! }
        assertNotEquals(keys[0], keys[1])
    }

    @Test
    fun `an action keeps the caller's key and sends its body as the contract writes it`() = runTest {
        val server = FakeServer { json("""{"ok":true,"recipients":null}""") }
        val request = ActionRequest(OpsAction.FreezeOrganization("org_1"), "123456")
        api(server).runAction(OpsAppSlug.catatkerja, request, "intent-0001")
        assertEquals("intent-0001", server.requests.single().headers["Idempotency-Key"])
        assertEquals(
            """{"action":{"action":"organization.freeze","organizationId":"org_1"},"totp":"123456"}""",
            server.bodies.single(),
        )
    }

    @Test
    fun `an action is never repeated by itself, and waits longer than hq does`() = runTest {
        val request = ActionRequest(OpsAction.DeleteAccount("u1"), "123456", "Rina")
        val lost = FakeServer { throw IOException("gone") }
        thrownBy<HqException.Unreachable> { api(lost).runAction(OpsAppSlug.catatsaldo, request, "k1") }
        val broken = FakeServer { json(error("app_unavailable"), 503) }
        thrownBy<HqException.Refused> { api(broken).runAction(OpsAppSlug.catatsaldo, request, "k1") }
        assertEquals(1, lost.requests.size)
        assertEquals(1, broken.requests.size)
        assertEquals(45_000L, broken.requests.single().getCapabilityOrNull(HttpTimeoutCapability)!!.requestTimeoutMillis)
    }

    @Test
    fun `a 401 ends the session of the token that was sent`() = runTest {
        val tokens = FakeTokens("old")
        val server = FakeServer { json(error("unauthorized"), 401) }
        thrownBy<HqException.Refused> { api(server, tokens).alerts() }
        assertEquals(listOf("old"), tokens.expired)
        assertNull(tokens.current)
        // A read is not repeated for it.
        assertEquals(1, server.requests.size)
    }

    @Test
    fun `an outdated app is told to update`() = runTest {
        var told = false
        val server = FakeServer { json(error("upgrade_required"), 426) }
        thrownBy<HqException.Refused> { api(server, onUpgrade = { told = true }).alerts() }
        assertTrue(told)
    }

    @Test
    fun `every call has a time limit`() = runTest {
        val server = FakeServer { json(ALERTS) }
        api(server).alerts()
        val limits = server.requests.single().getCapabilityOrNull(HttpTimeoutCapability)!!
        assertEquals(5_000L, limits.connectTimeoutMillis)
        assertEquals(10_000L, limits.socketTimeoutMillis)
        assertEquals(15_000L, limits.requestTimeoutMillis)
    }

    @Test
    fun `an answer that does not fit is not passed on`() = runTest {
        val server = FakeServer { json("""{"open":[]}""") }
        thrownBy<HqException.Unreadable> { api(server).alerts() }
    }
}
