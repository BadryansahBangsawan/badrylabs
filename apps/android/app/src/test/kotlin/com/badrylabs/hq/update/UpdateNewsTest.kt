package com.badrylabs.hq.update

import android.Manifest
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageInstaller
import androidx.test.core.app.ApplicationProvider
import com.badrylabs.hq.api.AndroidRelease
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "in")
class UpdateNewsTest {
    private val context = ApplicationProvider.getApplicationContext<Application>()
    private val manager = context.getSystemService(NotificationManager::class.java)
    private val news = UpdateNews(context, context.getSharedPreferences("update", Context.MODE_PRIVATE))
    private val release = AndroidRelease(2, "1.1.0", 1, "", AndroidRelease.Notes(listOf("Batas bisa diubah"), listOf("Limits")), "2026-12-31T10:00:00Z")

    private fun allow() = shadowOf(context).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
    private fun words() = manager.activeNotifications.map { it.notification.extras.getCharSequence(Notification.EXTRA_TITLE).toString() }

    @Test
    fun `a version is told once, and opens its page`() {
        allow()
        news.offer(release)
        assertEquals(listOf("Versi 1.1.0 sudah ada"), words())
        val intent = shadowOf(manager.activeNotifications.single().notification.contentIntent).savedIntent
        assertEquals(DeepLink.of(Destination.Update), intent.data)
        manager.cancelAll()
        news.offer(release)
        assertEquals(emptyList<String>(), words())
        news.offer(release.copy(versionCode = 3, versionName = "1.2.0"))
        assertEquals(listOf("Versi 1.2.0 sudah ada"), words())
    }

    @Test
    fun `what could not be shown is told later`() {
        news.offer(release)
        assertEquals(emptyList<String>(), words())
        allow()
        news.offer(release)
        assertEquals(listOf("Versi 1.1.0 sudah ada"), words())
    }

    @Test
    fun `its arrival is told only after the owner asked for it`() {
        allow()
        news.arrived("1.1.0")
        assertEquals(emptyList<String>(), words())
        news.handedOver(true)
        news.arrived("1.1.0")
        assertEquals(listOf("Sudah versi 1.1.0"), words())
        manager.cancelAll()
        news.arrived("1.1.0")
        assertEquals(emptyList<String>(), words())
    }

    @Test
    fun `every answer of the installer has a word`() {
        assertNull(PhoneInstaller.troubleOf(PackageInstaller.STATUS_SUCCESS))
        assertEquals(Trouble.Declined, PhoneInstaller.troubleOf(PackageInstaller.STATUS_FAILURE_ABORTED))
        assertEquals(Trouble.Blocked, PhoneInstaller.troubleOf(PackageInstaller.STATUS_FAILURE_BLOCKED))
        assertEquals(Trouble.NoRoom, PhoneInstaller.troubleOf(PackageInstaller.STATUS_FAILURE_STORAGE))
        assertEquals(Trouble.Damaged, PhoneInstaller.troubleOf(PackageInstaller.STATUS_FAILURE_CONFLICT))
        assertEquals(Trouble.Failed, PhoneInstaller.troubleOf(99))
    }
}
