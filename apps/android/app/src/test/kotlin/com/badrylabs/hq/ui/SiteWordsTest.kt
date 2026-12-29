package com.badrylabs.hq.ui

import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.Contacts
import com.badrylabs.hq.api.SiteApp
import com.badrylabs.hq.api.SiteDraft
import com.badrylabs.hq.api.SiteSnapshot
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.api.StoryState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SiteWordsTest {
    private fun app(slug: AppSlug, order: Int) =
        SiteApp(slug, order, SiteApp.Status.soon, SiteApp.Text("Judul", "Title"), SiteApp.Text("Segera", "Soon"), null)

    private val draft = SiteDraft(listOf(app(AppSlug.catatsaldo, 1), app(AppSlug.catatkerja, 0)))
    private val published = SiteSnapshot(4, "2026-12-01T00:00:00Z", draft.apps, Contacts("a", "62"), emptyList())
    private fun story(contact: String) = Story("1", "Halo", "Toko & Co", contact, StoryState.NEW, "2026-12-01T00:00:00Z")

    @Test
    fun `the same content has no changes, whatever the list order`() {
        assertTrue(sameToVisitors(SiteDraft(draft.apps.reversed()), published))
        assertEquals(listOf(SiteChange.What.Contacts), pendingChanges(draft, published, hasChanges = true).map { it.what })
    }

    @Test
    fun `every change is named`() {
        val form = SiteForm.of(draft.apps[0]).copy(status = SiteApp.Status.shown, titleId = " Baru ", link = "https://contoh.id")
        val next = form.into(draft, AppSlug.catatsaldo)
        assertEquals(listOf(SiteChange.What.Status, SiteChange.What.Title, SiteChange.What.Link), changesOf(next, published).map { it.what })
        assertEquals("Baru", next.apps[0].title.id)
        val swapped = SiteDraft(draft.apps.map { it.copy(order = 1 - it.order) })
        assertEquals("CatatSaldo, CatatKerja", changesOf(swapped, published).single().to)
        assertEquals(SiteChange.What.Apps, changesOf(draft, null).single().what)
    }

    @Test
    fun `a form is fine only with words and a whole address`() {
        val form = SiteForm.of(draft.apps[0])
        assertTrue(form.isFine)
        assertFalse(form.copy(titleEn = " ").isFine)
        assertEquals(SiteForm.Fault.TooLong, SiteForm.faultOf("x".repeat(TEXT_MAX + 1)))
        assertEquals(SiteForm.Fault.NotHttps, form.copy(link = "http://a.id").faultOfLink)
        assertEquals(SiteForm.Fault.Incomplete, form.copy(link = "https://").faultOfLink)
    }

    @Test
    fun `an answer goes to WhatsApp or mail and nothing can be slipped into the address`() {
        assertEquals("https://wa.me/6281200000001?text=Halo%0A%0A", answerLink(story("0812-0000-0001"), "Halo", "Cerita")!!.address)
        assertEquals("mailto:rina%26cc%3Da@contoh.id?subject=Ceritamu%20ini&body=Halo%0A%0A", answerLink(story("rina&cc=a@contoh.id"), "Halo", "Ceritamu ini")!!.address)
        assertNull(answerLink(story("javascript:alert(1)"), "Halo", "Cerita"))
    }

    @Test
    fun `a refused change takes back only itself`() {
        assertEquals("before", undone(now = "sent", sent = "sent", before = "before"))
        assertEquals("newer", undone(now = "newer", sent = "sent", before = "before"))
    }
}
