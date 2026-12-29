package com.badrylabs.hq.auth

import com.badrylabs.hq.api.ALERTS
import com.badrylabs.hq.api.ClientInfo
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.error
import com.badrylabs.hq.api.json
import com.badrylabs.hq.api.thrownBy
import io.ktor.http.HttpHeaders
import java.io.IOException
import javax.crypto.KeyGenerator
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class SignInTest {
    @get:Rule val folder = TemporaryFolder()

    private val key = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    private val file get() = folder.root.resolve("session")
    private var wipes = 0
    private fun store() = SessionStore(file, TokenCipher { key }) { wipes++ }

    private var reachable = true
    private val server = FakeServer { request ->
        if (!reachable) throw IOException("gone")
        when (request.url.encodedPath) {
            "/api/auth/sign-in/email" -> json(
                """{"twoFactorRedirect":true}""",
                200,
                "Set-Cookie" to "__Secure-two_factor=abc.def; Max-Age=600; HttpOnly",
                "Set-Cookie" to "__Secure-old=; Max-Age=0",
            )
            "/api/auth/two-factor/verify-totp",
            "/api/auth/two-factor/verify-backup-code",
            -> json("{}", 200, "set-auth-token" to "secret-token")
            "/api/auth/sign-out" -> json("""{"success":true}""")
            else -> json(ALERTS)
        }
    }
    private fun api(store: SessionStore) = HqApi(server.engine, "https://hq.test", ClientInfo("ua", 1), store)

    @Test
    fun `two steps with cookie and origin, then only the bearer token`() = runTest {
        val session = store()
        val api = api(session)
        val signIn = SignIn(api, session)
        signIn.code(signIn.password("owner@example.com", "a long password"), "123456")
        api.alerts()

        val (password, code, read) = server.requests
        assertEquals("""{"email":"owner@example.com","password":"a long password"}""", server.bodies[0])
        assertEquals("https://hq.test", password.headers[HttpHeaders.Origin])
        assertNull(password.headers[HttpHeaders.Cookie])
        assertEquals("https://hq.test", code.headers[HttpHeaders.Origin])
        assertEquals("__Secure-two_factor=abc.def", code.headers[HttpHeaders.Cookie])
        assertNull(code.headers[HttpHeaders.Authorization])
        assertEquals("Bearer secret-token", read.headers[HttpHeaders.Authorization])
        assertNull(read.headers[HttpHeaders.Cookie])
        assertTrue(session.signedIn.first())
    }

    @Test
    fun `signing in again ends the session before it on the server`() = runTest {
        val session = store()
        session.start("old-token")
        val signIn = SignIn(api(session), session)
        signIn.code(signIn.password("o@example.com", "p"), "123456")

        val out = server.requests.single { it.url.encodedPath == "/api/auth/sign-out" }
        assertEquals("Bearer old-token", out.headers[HttpHeaders.Authorization])
        assertEquals("secret-token", session.token())
    }

    @Test
    fun `the token survives a restart and is not readable in the file`() = runTest {
        val session = store()
        val signIn = SignIn(api(session), session)
        signIn.recoveryCode(signIn.password("o@example.com", "p"), "aaaaa-bbbbb")

        assertFalse(file.readBytes().decodeToString().contains("secret-token"))
        assertEquals("secret-token", store().token())
    }

    @Test
    fun `a file the key cannot open means signed out`() = runTest {
        file.writeBytes(ByteArray(64))
        assertNull(store().token())
        assertFalse(file.exists())
    }

    @Test
    fun `a wrong password changes nothing`() = runTest {
        val refusing = FakeServer { json(error("unauthorized", "Email atau kata sandi salah.", "password"), 401) }
        val session = store()
        val api = HqApi(refusing.engine, "https://hq.test", ClientInfo("ua", 1), session)
        val refused = thrownBy<HqException.Refused> { SignIn(api, session).password("o@example.com", "no") }
        assertEquals("password", refused.field)
        assertEquals(0, wipes)
    }

    @Test
    fun `sign-out revokes on the server and clears the phone`() = runTest {
        val session = store()
        session.start("secret-token")
        wipes = 0
        var before: String? = null
        assertTrue(SignIn(api(session), session, beforeSignOut = { before = session.token() }).signOut())
        assertEquals("secret-token", before)
        assertEquals("Bearer secret-token", server.requests.single().headers[HttpHeaders.Authorization])
        assertNull(session.token())
        assertFalse(file.exists())
        assertEquals(1, wipes)
    }

    @Test
    fun `sign-out without a network still clears the phone and says so`() = runTest {
        val session = store()
        session.start("secret-token")
        reachable = false
        assertFalse(SignIn(api(session), session).signOut())
        assertNull(session.token())
        assertFalse(file.exists())
    }

    @Test
    fun `an old token cannot end a newer session, and a late answer is not stored`() = runTest {
        val session = store()
        session.start("new")
        session.expire("old")
        assertEquals("new", session.token())
        var stored = false
        session.whileCurrent("old") { stored = true }
        assertFalse(stored)
    }
}
