package com.badrylabs.hq.push

import android.app.NotificationManager
import android.content.Context
import androidx.core.net.toUri
import androidx.test.core.app.ApplicationProvider
import com.badrylabs.hq.api.Alert
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class NoticeTest {
    private val data = mapOf("title" to "t", "body" to "b", "app" to "catatkerja", "alertId" to "al_1")

    private fun stack(vararg extra: Pair<String, String>) =
        DeepLink.backStack(DeepLink.of(Notice.from(data + extra)!!.destination)).drop(1)

    @Test
    fun `every alert kind of the contract opens something`() {
        for (kind in Alert.Kind.entries) assertNotNull(kind.name, Notice.from(data + ("kind" to kind.name)))
    }

    @Test
    fun `down, up again and a new story open the exact item`() {
        val down = Destination.ServerDown(AppSlug.catatkerja, "al_1")
        assertEquals(listOf(Destination.Alerts, down), stack("kind" to "server_down"))
        assertEquals(listOf(Destination.App(AppSlug.catatkerja)), stack("kind" to "server_down", "closed" to "true"))
        assertEquals(
            listOf(Destination.Stories, Destination.Story("s/1 ?")),
            stack("kind" to "new_story", "storyId" to "s/1 ?"),
        )
        assertEquals(listOf(Destination.Alerts), stack("kind" to "quota"))
        assertEquals(listOf(Destination.Alerts), stack("kind" to "job_failed"))
    }

    @Test
    fun `the link of an answer keeps the way back of its story`() {
        val answer = Destination.Story("s1", answer = true)
        assertEquals(listOf(Destination.Stories, answer), DeepLink.backStack(DeepLink.of(answer)).drop(1))
    }

    @Test
    fun `a change to the owner's own security opens the settings, loudly`() {
        val notice = Notice.from(data + ("kind" to "security"))!!
        assertEquals(Channel.Security, notice.channel)
        assertTrue(notice.channel.urgent)
        assertEquals(listOf(Destination.Settings), stack("kind" to "security"))
    }

    @Test
    fun `a link to a person or a business leads back over the list`() {
        fun stackOf(to: Destination) = DeepLink.backStack(DeepLink.of(to)).drop(1)
        assertEquals(listOf(Destination.Update), stackOf(Destination.Update))
        val business = Destination.Business("o/1 ?")
        val person = Destination.Person(OpsAppSlug.catatsaldo, "u/1 ?")
        assertEquals(listOf(Destination.Users, person), stackOf(person))
        assertEquals(listOf(Destination.Users, business), stackOf(business))
        assertEquals(listOf(Destination.Users, business, Destination.BusinessPeople(business.id)), stackOf(Destination.BusinessPeople(business.id)))
        assertEquals(listOf(Destination.Users, business, Destination.Announce(business.id)), stackOf(Destination.Announce(business.id)))
        assertEquals(listOf(Destination.Users), DeepLink.backStack("badrylabs-hq://open/person/other/u1".toUri()).drop(1))
    }

    @Test
    fun `the same alert keeps one tag, so a second delivery replaces the first`() {
        val kind = "kind" to "server_down"
        assertEquals(Notice.from(data + kind)!!.tag, Notice.from(data + kind + ("closed" to "true"))!!.tag)
    }

    @Test
    fun `an unknown message shows nothing and an unknown link opens the start`() {
        assertNull(Notice.from(data + ("kind" to "something_new")))
        assertNull(Notice.from(mapOf("kind" to "quota")))
        assertEquals(listOf(Destination.Overview), DeepLink.backStack(null))
        assertEquals(
            listOf(Destination.Overview),
            DeepLink.backStack(android.net.Uri.parse("https://example.com/story/1")),
        )
    }

    @Test
    fun `each kind has its channel`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        Notifications.createChannels(context)
        val made = context.getSystemService(NotificationManager::class.java).notificationChannels.map { it.id }
        assertEquals(Channel.entries.map { it.id }.sorted(), made.sorted())
    }
}
