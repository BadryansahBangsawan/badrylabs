package com.badrylabs.hq.push

import android.Manifest
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.test.core.app.ApplicationProvider
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.api.StoryState
import com.badrylabs.hq.auth.SessionStore
import com.badrylabs.hq.auth.TokenCipher
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import javax.crypto.KeyGenerator
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "in")
class NotificationsTest {
    @get:Rule val folder = TemporaryFolder()

    private val context = ApplicationProvider.getApplicationContext<Application>()
    private val manager = context.getSystemService(NotificationManager::class.java)
    private val key = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    private val session by lazy { SessionStore(folder.root.resolve("session"), TokenCipher { key }) {} }
    private var now = 1_800_000_000_000
    private val mutes = Mutes(context.getSharedPreferences("mutes", Context.MODE_PRIVATE)) { now }
    private var stored: Story? = null
    private val notifications by lazy { Notifications(context, session, mutes) { id -> stored?.takeIf { it.id == id } } }

    private val down = mapOf("kind" to "server_down", "title" to "CatatKerja tidak menjawab", "body" to "Dua pemeriksaan gagal.", "app" to "catatkerja", "alertId" to "al_1")
    private val fresh = mapOf("kind" to "new_story", "title" to "Cerita baru masuk", "body" to "Ketuk untuk membacanya.", "storyId" to "s1")
    private val written = Story("s1", "Butuh stok yang nyambung.", "Toko Contoh", "+62 812 0000 0001", StoryState.NEW, "2026-12-29T07:20:00Z")

    @Before
    fun signIn() = runBlocking {
        shadowOf(context).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        Notifications.createChannels(context)
        session.start("tok")
    }

    private fun only(): Notification = manager.activeNotifications.single().notification
    private val Notification.title get() = extras.getCharSequence(Notification.EXTRA_TITLE).toString()
    private val Notification.text get() = extras.getCharSequence(Notification.EXTRA_TEXT).toString()
    private val Notification.labels get() = actions.orEmpty().map { it.title.toString() }
    private fun Notification.leads(button: Int) = shadowOf(actions[button].actionIntent).savedIntent.data

    /** The phone keeps quiet about a child of a group that only its summary may announce. */
    private val Notification.silent get() = groupAlertBehavior == Notification.GROUP_ALERT_SUMMARY && NotificationCompat.getGroup(this) != null

    @Test
    fun `an outage has the logo, its time and two buttons`() = runTest {
        notifications.arrive(down, 1_234)
        val notice = only()
        assertEquals("CatatKerja mati", notice.title)
        assertEquals("Dua pemeriksaan gagal.", notice.text)
        assertEquals(1_234L, notice.`when`)
        assertNotNull(notice.getLargeIcon())
        assertEquals(listOf("Lihat", "Diamkan 1 jam"), notice.labels)
        assertEquals(DeepLink.of(Destination.ServerDown(AppSlug.catatkerja, "al_1")), notice.leads(0))
        assertFalse(notice.silent)
    }

    @Test
    fun `the end of an outage takes its place, without the buttons`() = runTest {
        notifications.arrive(down, 1)
        notifications.arrive(down + mapOf("title" to "Server hidup lagi", "closed" to "true"), 2)
        assertEquals("Server hidup lagi", only().title)
        assertEquals(emptyList<String>(), only().labels)
        assertFalse(only().silent)
    }

    @Test
    fun `muting keeps every notice of that app quiet for an hour, and only of that app`() = runTest {
        notifications.arrive(down, 1)
        val press = shadowOf(only().actions[1].actionIntent).savedIntent
        val (data, at) = Notifications.readMute(press)!!
        notifications.mute(data, at)
        assertTrue(only().silent)
        assertEquals(1L, only().`when`)
        assertTrue(only().text.startsWith("Diam sampai "))
        assertEquals(listOf("Lihat", "Diamkan 1 jam"), only().labels)

        notifications.arrive(down + ("closed" to "true"), 2)
        assertTrue(only().silent)
        manager.cancelAll()
        notifications.arrive(down + mapOf("app" to "catatsaldo", "alertId" to "al_2"), 3)
        assertFalse(only().silent)

        manager.cancelAll()
        now += 30 * 60_000
        mutes.mute(AppSlug.catatkerja)
        now += 59 * 60_000
        notifications.arrive(down, 4)
        assertTrue(only().silent)
        now += 60_000
        notifications.arrive(down, 5)
        assertFalse(only().silent)
    }

    @Test
    fun `a clock that was set back does not mute for longer`() {
        mutes.mute(AppSlug.catatkerja)
        now -= 24 * 60 * 60_000
        assertNull(mutes.until(AppSlug.catatkerja))
    }

    @Test
    fun `a story shows who wrote once it is stored, quietly and at its own time`() = runTest {
        notifications.arrive(fresh, 77)
        assertEquals("Cerita baru masuk", only().title)
        assertEquals(listOf("Buka"), only().labels)
        notifications.fillStories()
        assertEquals("Cerita baru masuk", only().title)

        stored = written
        notifications.fillStories()
        assertEquals("Toko Contoh", only().title)
        assertEquals("Butuh stok yang nyambung.", only().text)
        assertEquals(77L, only().`when`)
        assertTrue(only().silent)
        assertEquals(listOf("Balas WhatsApp", "Buka"), only().labels)
        // Through the app, so through its lock.
        assertEquals(DeepLink.of(Destination.Story("s1", answer = true)), only().leads(0))
        assertEquals(DeepLink.of(Destination.Story("s1")), only().leads(1))
    }

    @Test
    fun `a story that was swept away does not come back`() = runTest {
        notifications.arrive(fresh, 1)
        manager.cancelAll()
        stored = written
        notifications.fillStories()
        assertEquals(0, manager.activeNotifications.size)
    }

    @Test
    fun `an address gets a mail and anything else only the app`() = runTest {
        stored = written.copy(contact = "toko@contoh.id")
        notifications.arrive(fresh, 1)
        assertEquals(listOf("Balas email", "Buka"), only().labels)
        stored = written.copy(contact = "@tokocontoh")
        notifications.arrive(fresh, 1)
        assertEquals(listOf("Buka"), only().labels)
    }

    @Test
    fun `a locked phone learns nothing about a story or the account`() = runTest {
        stored = written
        val warning = mapOf("kind" to "security", "title" to "Masuk dari HP Rina", "body" to "Pixel milik Rina, Serui", "alertId" to "al_9")
        for (data in listOf(fresh, warning)) {
            manager.cancelAll()
            notifications.arrive(data, 1)
            val notice = only()
            assertEquals(Notification.VISIBILITY_PRIVATE, notice.visibility)
            val public = notice.publicVersion
            val all = public.extras.keySet().joinToString { @Suppress("DEPRECATION") "${public.extras.get(it)}" }
            for (secret in listOf("Toko Contoh", "Butuh stok", "0812", "812 0000", "Rina", "Serui")) assertFalse(secret in all)
            assertEquals(emptyList<String>(), public.labels)
            assertNull(public.getLargeIcon())
        }
    }

    @Test
    fun `without a session nothing arrives`() = runTest {
        session.end()
        notifications.arrive(down, 1)
        assertEquals(0, manager.activeNotifications.size)
    }
}
