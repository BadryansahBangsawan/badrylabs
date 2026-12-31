package com.badrylabs.hq.crash

import com.badrylabs.hq.api.AndroidCrash
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.api.api
import com.badrylabs.hq.api.json
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import java.io.File
import java.io.IOException
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** Every name in it is made up. */
class CrashReportsTest {
    @get:Rule val folder = TemporaryFolder()
    private val file by lazy { File(folder.root, "crash.json") }
    private val reports by lazy { CrashReports(file, "1.0.0", 36) }
    private val before = Thread.getDefaultUncaughtExceptionHandler()

    @After fun restore() = Thread.setDefaultUncaughtExceptionHandler(before)

    private val secrets = listOf(
        "Rina Lestari", "rina@contoh.id", "6281200000001", "Butuh stok yang nyambung", "tok_rahasia_123",
        "cari-si-rina", "/api/v1/apps/catatkerja/accounts?q=",
    )
    private val address = "https://hq.badrylabs.com/api/v1/apps/catatkerja/accounts?q=cari-si-rina"

    private fun kept(error: Throwable): AndroidCrash {
        reports.keep(error)
        for (secret in secrets) assertFalse("\"$secret\" in ${file.readText()}", secret in file.readText())
        return HqJson.decodeFromString(file.readText())
    }

    @Test
    fun `no message of any cause is kept, only kinds and the place`() {
        val error = IllegalStateException(
            "Rina Lestari <rina@contoh.id> 6281200000001",
            IllegalArgumentException("Bearer tok_rahasia_123", IOException("GET $address")),
        ).apply { addSuppressed(RuntimeException("Butuh stok yang nyambung")) }
        val crash = kept(error)
        assertEquals(listOf("java.lang.IllegalStateException", "java.lang.IllegalArgumentException", "java.io.IOException"), crash.kinds)
        assertTrue(crash.place, crash.place.startsWith("com.badrylabs.hq.crash.CrashReportsTest."))
        assertEquals(error.stackTrace.first().lineNumber.toLong(), crash.line)
        assertEquals("1.0.0" to 36L, crash.versionName to crash.android)
        val allowed = Regex("""[\w.$<>-]{1,200}""")
        for (name in crash.kinds + crash.place) assertTrue(name, allowed.matches(name))
    }

    @Test
    fun `an answer that cannot be read is not quoted`() {
        val body = """{"id":"s1","name":"Rina Lestari","contact":"rina@contoh.id","text":"Butuh stok yang nyambung"}"""
        val error = runCatching { HqJson.decodeFromString<Story>(body.dropLast(1)) }.exceptionOrNull()!!
        assertTrue("the test needs a message that quotes", "Rina Lestari" in error.message.orEmpty())
        kept(error)
    }

    @Test
    fun `the causes of a failed call are not even named`() {
        val crash = kept(RuntimeException(HqException.Unreachable(IOException("GET $address"))))
        assertEquals(listOf("java.lang.RuntimeException", HqException.Unreachable::class.java.name), crash.kinds)
        kept(HqException.Refused(422, null, "Rina Lestari sudah nonaktif"))
    }

    @Test
    fun `causes in a circle come to an end, and an error without a place has one`() {
        val first = RuntimeException("a")
        first.initCause(RuntimeException("b", first))
        assertEquals(4, kept(first).kinds.size)
        assertEquals("unknown", kept(RuntimeException().apply { stackTrace = emptyArray() }).place)
    }

    @Test
    fun `the phone still handles the crash itself, also when the report cannot be written`() {
        val seen = mutableListOf<Throwable>()
        Thread.setDefaultUncaughtExceptionHandler { _, error -> seen += error }
        val error = IllegalStateException()
        reports.watch()
        Thread.getDefaultUncaughtExceptionHandler()!!.uncaughtException(Thread.currentThread(), error)
        assertTrue(file.exists())
        CrashReports(File(folder.root, "no/such/folder"), "1.0.0", 36).watch()
        Thread.getDefaultUncaughtExceptionHandler()!!.uncaughtException(Thread.currentThread(), error)
        assertEquals(listOf<Throwable>(error, error), seen)
    }

    @Test
    fun `the next start sends it once, without the token, and keeps it while hq is away`() = runBlocking {
        var status: Int? = null
        val server = FakeServer {
            when (val now = status) {
                null -> throw IOException("no network")
                204 -> respond("", HttpStatusCode.NoContent)
                else -> json("{}", now)
            }
        }
        val api = api(server)
        reports.send(api::reportCrash)
        assertEquals("nothing to tell", 0, server.requests.size)
        reports.keep(IllegalStateException())
        reports.send(api::reportCrash)
        assertTrue(file.exists())
        for (later in listOf(429, 500, 503)) {
            status = later
            reports.send(api::reportCrash)
            assertTrue("$later is not about the report", file.exists())
        }
        status = 204
        reports.send(api::reportCrash)
        assertFalse(file.exists())
        assertEquals("/api/errors/android", server.requests.last().url.encodedPath)
        assertNull(server.requests.last().headers[HttpHeaders.Authorization])
        assertTrue("IllegalStateException" in server.bodies.last())
        reports.keep(IllegalStateException())
        status = 400
        reports.send(api::reportCrash)
        assertFalse("a refusal stays one", file.exists())
    }
}
