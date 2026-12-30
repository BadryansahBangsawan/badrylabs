package com.badrylabs.hq

import android.app.Activity
import android.app.Instrumentation
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.IntentFilter
import android.os.SystemClock
import androidx.test.platform.app.InstrumentationRegistry
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.StoryState
import com.badrylabs.hq.lock.Biometrics
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.push.PushService
import com.google.firebase.messaging.RemoteMessage
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/** A push as it comes in, the notice in the phone's own list, and what its buttons do. */
class PushTest : HqTest() {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val manager = app.getSystemService(NotificationManager::class.java)
    private val down = mapOf("kind" to "server_down", "title" to "CatatKerja tidak menjawab", "body" to "Dua pemeriksaan berturut-turut gagal.", "app" to "catatkerja", "alertId" to "a1")
    private val fresh = mapOf("kind" to "new_story", "title" to "Cerita baru masuk", "body" to "Ketuk untuk membacanya.", "storyId" to "s1")

    private fun push(data: Map<String, String>) {
        val service = PushService()
        ContextWrapper::class.java.getDeclaredMethod("attachBaseContext", Context::class.java).apply { isAccessible = true }.invoke(service, app)
        service.onMessageReceived(RemoteMessage.Builder("hq").setData(data).build())
    }

    private fun signIn() = runBlocking { app.session.start("token") }

    /** The list of the phone follows a moment later. */
    private fun notice(what: String, holds: (Notification) -> Boolean): Notification {
        val end = SystemClock.uptimeMillis() + 15_000
        while (SystemClock.uptimeMillis() < end) {
            manager.activeNotifications.map { it.notification }.find(holds)?.let { return it }
            SystemClock.sleep(50)
        }
        throw AssertionError("no notice with $what: ${manager.activeNotifications.map { it.notification.title }}")
    }

    private val Notification.title get() = extras.getCharSequence(Notification.EXTRA_TITLE).toString()
    private fun Notification.button(label: String) = actions.first { it.title.toString() == label }.actionIntent

    @Test
    fun aPushRefreshesWhatIsStoredAndFillsTheStoryIn() {
        empty()
        push(fresh)
        SystemClock.sleep(500)
        assertEquals("a push without a session", 0, manager.activeNotifications.size)
        signIn()
        push(fresh)
        // The work it started asks hq, stores the story and fills the notice.
        val notice = notice("the name") { it.title == "Toko bangunan, 3 cabang" }
        assertEquals(listOf("Balas WhatsApp", "Buka"), notice.actions.map { it.title.toString() })
        assertTrue(server.requests.any { it.startsWith("GET /overview") })
    }

    @Test
    fun theButtonForAnHourOfSilenceWorksAndSigningOutForgetsIt() {
        signIn()
        push(down)
        notice("an outage") { it.title == "CatatKerja mati" }.button("Diamkan 1 jam").send()
        notice("the end of the silence") { it.extras.getCharSequence(Notification.EXTRA_TEXT)?.startsWith("Diam sampai ") == true }
        assertNotNull(app.notifications.mutes.until(AppSlug.catatkerja))
        runBlocking { app.session.end() }
        assertNull(app.notifications.mutes.until(AppSlug.catatkerja))
        empty()
    }

    private fun empty() {
        val end = SystemClock.uptimeMillis() + 5_000
        while (manager.activeNotifications.isNotEmpty() && SystemClock.uptimeMillis() < end) SystemClock.sleep(50)
        assertEquals(0, manager.activeNotifications.size)
    }

    /** Catches what would open WhatsApp. */
    private fun whatsapp(block: (Instrumentation.ActivityMonitor) -> Unit) {
        val filter = IntentFilter(Intent.ACTION_VIEW).apply {
            addDataScheme("https")
            addDataAuthority("wa.me", null)
        }
        val monitor = instrumentation.addMonitor(filter, Instrumentation.ActivityResult(Activity.RESULT_OK, null), true)
        try {
            block(monitor)
        } finally {
            instrumentation.removeMonitor(monitor)
        }
    }

    @Test
    fun answeringFromANoticeAsksForTheFingerFirst() {
        app.finger.enrolled = true
        app.lock.set(true)
        app.lock.leave()
        whatsapp { monitor ->
            open(Destination.Story("s1", answer = true))
            see("Halo, Badry")
            seeNot("Butuh stok yang nyambung antar cabang.")
            seeNot("Toko bangunan, 3 cabang")
            assertEquals(0, monitor.hits)

            app.finger.answer(Biometrics.Outcome.Opened)
            compose.waitUntil("WhatsApp opened", 10_000) { monitor.hits == 1 }
            asked("""PATCH /stories/s1 {"state":"answered"}""")
            assertFalse(server.requests.any { """"read"""" in it })
            // Coming back or turning the phone does not write a second time.
            scenario.recreate()
            see("Butuh stok yang nyambung antar cabang.")
            compose.waitForIdle()
            assertEquals(1, monitor.hits)
            assertEquals(StoryState.answered, server.stories.first { it.id == "s1" }.state)
        }
    }

    @Test
    fun everyButtonThatOpensTheAppMeetsTheLock() {
        app.finger.enrolled = true
        app.lock.set(true)
        server.overview = Sample.down(server.overview)
        signIn()
        for ((data, label) in listOf(down to "Lihat", fresh to "Buka")) {
            app.lock.leave()
            push(data)
            val button = notice(label) { n -> n.actions.orEmpty().any { it.title.toString() == label } }.button(label)
            val monitor = instrumentation.addMonitor(MainActivity::class.java.name, null, false)
            val options = android.app.ActivityOptions.makeBasic().setPendingIntentBackgroundActivityStartMode(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
            button.send(app, 0, null, null, null, null, options.toBundle())
            val opened = monitor.waitForActivityWithTimeout(10_000)
            instrumentation.removeMonitor(monitor)
            assertNotNull(opened)
            see("Halo, Badry")
            seeNot("menit mati")
            seeNot("Butuh stok yang nyambung antar cabang.")
            instrumentation.runOnMainSync { opened.finish() }
            instrumentation.waitForIdleSync()
        }
    }

    /** The list of the phone in light and dark: `-e gallery <folder>`. */
    @Test
    fun pictures() {
        val folder = InstrumentationRegistry.getArguments().getString("gallery")
        assumeTrue(folder != null)
        fun shell(command: String) = instrumentation.uiAutomation.executeShellCommand(command).use { SystemClock.sleep(1_500) }
        fun shot(name: String) = File(app.getExternalFilesDir(folder), "$name.png").outputStream().use {
            instrumentation.uiAutomation.takeScreenshot().compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it)
        }
        shell("input keyevent HOME")
        for ((night, name) in listOf("no" to "terang", "yes" to "gelap")) {
            shell("cmd uimode night $night")
            signIn()
            push(fresh)
            notice("the name") { it.title == "Toko bangunan, 3 cabang" }
            // The first of the list is open, with its buttons.
            shell("cmd statusbar expand-notifications")
            shot("notifikasi-cerita-$name")
            push(down)
            val outage = notice("an outage") { it.title == "CatatKerja mati" }
            shell("true")
            shot("notifikasi-mati-$name")
            outage.button("Diamkan 1 jam").send()
            shell("true")
            shot("notifikasi-diam-$name")
            shell("cmd statusbar collapse")
        }
        shell("cmd uimode night no")
    }
}
