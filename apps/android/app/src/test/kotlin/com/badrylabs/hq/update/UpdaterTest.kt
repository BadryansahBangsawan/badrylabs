package com.badrylabs.hq.update

import android.content.Intent
import com.badrylabs.hq.api.AndroidRelease
import com.badrylabs.hq.api.AndroidReleases
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.api
import com.badrylabs.hq.api.error
import com.badrylabs.hq.api.json
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.client.request.HttpResponseData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.utils.io.ByteChannel
import io.ktor.utils.io.ByteReadChannel
import io.ktor.utils.io.close
import io.ktor.utils.io.writeFully
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** From finding a version to handing it to the phone, with a server and a phone that the test controls. */
@RunWith(RobolectricTestRunner::class)
class UpdaterTest {
    @get:Rule val temporary = TemporaryFolder()
    private val folder by lazy { File(temporary.root, "update") }
    private val scope = CoroutineScope(Dispatchers.Default)
    private val bytes = ByteArray(200_000) { (it % 251).toByte() }
    private val release = AndroidRelease(2, "1.1.0", bytes.size.toLong(), sha(bytes), AndroidRelease.Notes(listOf("Baru"), listOf("New")), "2026-12-31T10:00:00Z")
    private var newest: AndroidRelease? = release
    private var minimum = 1L
    private var time = 1_000_000L

    /** What the server does with a request for the file; the whole of it when there is nothing left. */
    private val files = ArrayDeque<MockRequestHandleScope.(HttpRequestData) -> HttpResponseData>()
    private var offline = false
    private val server = FakeServer { request ->
        if (offline) throw IOException("no network")
        if (request.url.encodedPath == "/api/android/release") {
            json(HqJson.encodeToString(AndroidReleases.serializer(), AndroidReleases(newest, minimum)))
        } else {
            (files.removeFirstOrNull() ?: { whole(it) })(request)
        }
    }

    private class Phone : Installer {
        var allows = true
        var fits = true
        var answer: Trouble? = null
        var surprise: Exception? = null
        var question: Intent? = null
        var gate: CompletableDeferred<Unit>? = null
        val handed = MutableStateFlow(emptyList<ByteArray>())
        val installed get() = handed.value
        override fun allowed() = allows
        override fun accepts(file: File, versionCode: Long) = fits
        override suspend fun install(file: File, onQuestion: (Intent) -> Unit): Trouble? {
            handed.value += file.readBytes()
            question?.let(onQuestion)
            gate?.await()
            surprise?.let { throw it }
            return answer
        }
    }

    private val phone = Phone()
    private val updater by lazy { api(server).let { api -> Updater(1, folder, { api }, phone, scope) { time } } }

    @After fun stop() = scope.cancel()

    private fun sha(of: ByteArray) = MessageDigest.getInstance("SHA-256").digest(of).joinToString("") { "%02x".format(it) }

    private fun from(request: HttpRequestData) = request.headers[HttpHeaders.Range]?.removePrefix("bytes=")?.removeSuffix("-")?.toInt() ?: 0

    private fun MockRequestHandleScope.whole(request: HttpRequestData): HttpResponseData {
        val at = from(request)
        return respond(ByteReadChannel(bytes.copyOfRange(at, bytes.size)), if (at > 0) HttpStatusCode.PartialContent else HttpStatusCode.OK)
    }

    /** Sends [count] bytes and then the connection is gone. */
    private fun MockRequestHandleScope.breaks(request: HttpRequestData, count: Int): HttpResponseData {
        val at = from(request)
        val body = ByteChannel(autoFlush = true)
        scope.launch {
            body.writeFully(bytes.copyOfRange(at, at + count))
            // What was sent has arrived before the connection ends.
            delay(200)
            body.close(IOException("gone"))
        }
        return respond(body, if (at > 0) HttpStatusCode.PartialContent else HttpStatusCode.OK)
    }

    private fun updated(until: (UpdateState) -> Boolean): UpdateState = runBlocking {
        updater.start()
        withTimeout(10_000) { updater.state.first(until) }
    }

    /** Until the phone was handed a file for the [times]th time. */
    private fun installed(times: Int = 1) = runBlocking {
        updater.start()
        withTimeout(10_000) { phone.handed.first { it.size == times } }
    }

    private fun failed(): Step.Failed = updated { it.step is Step.Failed }.step as Step.Failed
    private fun ranges() = server.requests.filter { "release/2" in it.url.encodedPath }.map { it.headers[HttpHeaders.Range] }

    @Test
    fun `a newer version is offered, this one or an older one is not`() = runBlocking {
        updater.check()
        assertEquals(release, updater.state.value.next)
        assertFalse(updater.state.value.tooOld)
        for (code in listOf(1L, 0L)) {
            newest = release.copy(versionCode = code)
            updater.check()
            assertNull(updater.state.value.next)
        }
        newest = null
        updater.check()
        assertNull(updater.state.value.next)
        assertEquals(time, updater.state.value.checkedAt)
    }

    @Test
    fun `a build is too old below the minimum, or when a call was refused for it`() = runBlocking {
        minimum = 2
        updater.check()
        assertTrue(updater.state.value.tooOld)
        // hq has the last word, also when the limit was raised by mistake.
        minimum = 1
        updater.check()
        assertFalse(updater.state.value.tooOld)
        updater.refusedByServer()
        assertTrue(updater.state.value.tooOld)
    }

    @Test
    fun `without a network the version that was found stays`() = runBlocking {
        updater.check()
        offline = true
        updater.check()
        assertEquals(release, updater.state.value.next)
        assertTrue(updater.state.value.checkError is HqException.Unreachable)
        assertFalse(updater.state.value.checking)
    }

    @Test
    fun `the file is loaded without the token, checked and handed to the phone`() {
        installed()
        assertArrayEquals(bytes, phone.installed.single())
        val request = server.requests.last()
        assertEquals("/api/android/release/2", request.url.encodedPath)
        assertNull(request.headers[HttpHeaders.Authorization])
    }

    @Test
    fun `a second tap while it runs changes nothing`() {
        phone.gate = CompletableDeferred()
        updated { it.step == Step.Installing }
        updater.start()
        Thread.sleep(100)
        assertEquals(1, ranges().size)
        assertEquals(1, phone.installed.size)
    }

    @Test
    fun `a connection that breaks goes on where it stopped`() {
        files += { breaks(it, 70_000) }
        files += { breaks(it, 70_000) }
        installed()
        assertArrayEquals(bytes, phone.installed.single())
        val (first, second, third) = ranges()
        assertNull(first)
        assertTrue("$second", second!!.removePrefix("bytes=").removeSuffix("-").toInt() in 1..70_000)
        assertTrue("$third", third!!.removePrefix("bytes=").removeSuffix("-").toInt() > second.removePrefix("bytes=").removeSuffix("-").toInt())
    }

    @Test
    fun `a connection that died before the first byte is replaced by another`() {
        files += { throw IOException("stale") }
        installed()
        assertEquals(2, ranges().size)
        assertArrayEquals(bytes, phone.installed.single())
    }

    @Test
    fun `when nothing comes any more it stops, and the next try goes on`() {
        files += { breaks(it, 70_000) }
        repeat(2) { files += { throw IOException("no network") } }
        assertEquals(Trouble.NoAnswer, failed().trouble)
        assertTrue(phone.installed.isEmpty())
        val there = File(folder, "2.apk").length()
        assertTrue("$there", there in 1..70_000)
        installed()
        assertEquals("bytes=$there-", ranges().last())
        assertArrayEquals(bytes, phone.installed.single())
    }

    @Test
    fun `a server that starts over gets a file that starts over`() {
        folder.mkdirs()
        File(folder, "2.apk").writeBytes(bytes.copyOf(500))
        files += { respond(ByteReadChannel(bytes), HttpStatusCode.OK) }
        installed()
        assertArrayEquals(bytes, phone.installed.single())
    }

    @Test
    fun `a file that is not what hq described is thrown away and never installed`() {
        files += { respond(ByteReadChannel(ByteArray(bytes.size)), HttpStatusCode.OK) }
        assertEquals(Trouble.Damaged, failed().trouble)
        assertTrue(phone.installed.isEmpty())
        assertFalse(File(folder, "2.apk").exists())
        installed()
        assertArrayEquals(bytes, phone.installed.single())
    }

    @Test
    fun `a file by another maker is never installed`() {
        phone.fits = false
        assertEquals(Trouble.Damaged, failed().trouble)
        assertTrue(phone.installed.isEmpty())
        assertFalse(File(folder, "2.apk").exists())
    }

    @Test
    fun `without permission nothing is loaded`() {
        phone.allows = false
        assertEquals(Trouble.NotAllowed, failed().trouble)
        assertTrue(ranges().isEmpty())
    }

    @Test
    fun `a no of the owner keeps the file for the next try`() {
        phone.question = Intent("ask")
        phone.gate = CompletableDeferred()
        phone.answer = Trouble.Declined
        val asking = updated { it.step is Step.Asking }.step as Step.Asking
        assertEquals("ask", asking.question.action)
        phone.gate!!.complete(Unit)
        assertEquals(Trouble.Declined, runBlocking { updater.state.first { it.step is Step.Failed } }.let { it.step as Step.Failed }.trouble)
        phone.question = null
        installed(2)
        assertEquals(1, ranges().size)
    }

    @Test
    fun `a refusal or an empty answer is said, not repeated`() {
        files += { json(error("not_found", "Versi ini tidak ada."), 404) }
        val refused = failed()
        assertEquals("Versi ini tidak ada.", (refused.error as HqException.Refused).message)
        assertEquals(1, ranges().size)
        newest = null
        runBlocking { updater.check() }
        assertEquals(Trouble.NothingNew, updated { (it.step as? Step.Failed)?.trouble == Trouble.NothingNew }.step.let { it as Step.Failed }.trouble)
    }

    @Test
    fun `a tap at the very moment of a failure counts`() {
        phone.answer = Trouble.Blocked
        // Unconfined: runs inside the update of the state, before anything after it.
        scope.launch(Dispatchers.Unconfined) {
            updater.state.first { it.step is Step.Failed }
            updater.start()
        }
        installed(2)
    }

    @Test
    fun `looking again puts away how the last try ended`() {
        phone.answer = Trouble.Blocked
        assertEquals(Trouble.Blocked, failed().trouble)
        runBlocking { updater.check() }
        assertEquals(Step.Idle, updater.state.value.step)
    }

    @Test
    fun `files of other versions are cleared away`() = runBlocking {
        folder.mkdirs()
        for (name in listOf("1.apk", "2.apk", "3.apk")) File(folder, name).writeText("x")
        updater.check()
        assertEquals(listOf("2.apk"), folder.list()!!.toList())
    }

    @Test
    fun `looking again while one is installed does not take its file away`() = runBlocking {
        phone.gate = CompletableDeferred()
        installed()
        newest = release.copy(versionCode = 3, versionName = "1.2.0")
        updater.check()
        assertTrue(File(folder, "2.apk").exists())
        assertEquals(3L, updater.state.value.next?.versionCode)
        phone.gate!!.complete(Unit)
        withTimeout(10_000) { updater.state.first { !it.step.running } }
        updater.check()
        assertFalse("nobody needs it now", File(folder, "2.apk").exists())
    }

    @Test
    fun `a phone that breaks in a way nobody foresaw is a failure, not the end of the app`() {
        phone.surprise = IllegalStateException("too many sessions")
        assertEquals(Trouble.Failed, failed().trouble)
        phone.surprise = null
        installed(times = 2)
    }
}
