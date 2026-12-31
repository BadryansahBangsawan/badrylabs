package com.badrylabs.hq.ui

import android.app.Application
import android.content.res.Resources
import androidx.test.core.app.ApplicationProvider
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class)
class WordsTest {
    private val words: Resources get() = ApplicationProvider.getApplicationContext<Application>().resources
    private val say get() = Say(words, WIB)

    @Test
    @Config(qualifiers = "in")
    fun `numbers and times in Indonesian`() {
        assertEquals("12.480", say.short(12_480))
        assertEquals("128 rb", say.short(128_450))
        assertEquals("0,4 jt", say.requests(400_000))
        assertEquals("8,4 GB", say.bytes(8_400_000_000))
        assertEquals("0,4%", say.percent(0.004))
        assertEquals("1 orang", say.people(1))
        assertEquals("22.00", say.hour("22:00"))
        assertEquals("4 menit", say.span(Span.of(4 * 60_000)))
    }

    @Test
    @Config(qualifiers = "en")
    fun `numbers and times in English`() {
        assertEquals("12,480", say.short(12_480))
        assertEquals("1 person", say.people(1))
        assertEquals("2 people", say.people(2))
        assertEquals("22:00", say.hour("22:00"))
    }

    @Test
    @Config(qualifiers = "in")
    fun `yesterday is a day of Jakarta, not 24 hours`() {
        val now = millis("2026-12-29T17:30:00Z")
        assertEquals("Kemarin", say.ago("2026-12-29T16:20:00Z", now))
        assertEquals("30 menit lalu", say.ago("2026-12-29T17:00:00Z", now))
        assertEquals("28 Des", say.ago("2026-12-28T10:00:00Z", now))
        assertEquals("00.10", say.recent("2026-12-29T17:10:00Z", now))
        assertEquals("31 Desember 2025", say.heading(LocalDate.parse("2025-12-31"), LocalDate.parse("2026-12-30")))
    }

    @Test
    @Config(qualifiers = "in")
    fun `what was kept from another day says its day`() {
        val now = millis("2026-12-29T17:30:00Z")
        assertEquals("00.10", say.since(millis("2026-12-29T17:10:00Z"), now))
        assertEquals("29 Des 23.20", say.since(millis("2026-12-29T16:20:00Z"), now))
    }

    @Test
    @Config(qualifiers = "in")
    fun `too many attempts say when the next one counts`() {
        assertEquals("Kebanyakan nyoba. Coba lagi 40 detik lagi.", say.tooOften(40))
        assertEquals("Kebanyakan nyoba. Coba lagi 2 menit lagi.", say.tooOften(61))
        assertEquals("Kebanyakan nyoba. Tunggu sebentar, lalu coba lagi.", say.tooOften(null))
    }

    @Test
    fun `contacts are taken the way people write them`() {
        assertEquals("badry.labs", cleanInstagram(" https://www.instagram.com/badry.labs/?hl=id"))
        assertEquals("badry.labs", cleanInstagram("@badry.labs"))
        assertEquals("628524430", cleanWhatsapp("0852-4430"))
        assertEquals("628524430", cleanWhatsapp("+62 852 4430"))
        assertNull(faultOfWhatsapp("6281200000000"))
        assertEquals(ContactFault.Wrong, faultOfWhatsapp("123"))
        assertEquals(ContactFault.Missing, faultOfInstagram(""))
        assertEquals(ContactFault.Wrong, faultOfInstagram("a b"))
    }

    @Test
    fun `devices are named by program and system`() {
        assertEquals(DeviceName(true, null, "Android"), DeviceName.of("badrylabs-hq/1.0.0 (Android 16; Pixel 7)"))
        assertEquals(DeviceName(false, "Chrome", "Mac"), DeviceName.of("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0 Safari/537.36"))
        assertEquals(DeviceName(false, null, null), DeviceName.of("curl/8"))
    }
}
