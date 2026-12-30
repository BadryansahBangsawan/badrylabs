package com.badrylabs.hq

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipe
import androidx.compose.ui.geometry.Offset
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.SiteApp
import com.badrylabs.hq.api.StoryState
import com.badrylabs.hq.nav.Destination
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The states of each screen and what can be done on it. */
class ScreensTest : HqTest() {
    private fun line() = named("Orang aktif per hari")
    private fun reads() = line().fetchSemanticsNode().config[SemanticsProperties.StateDescription]
    private fun switch(name: String) = compose.onNode(isToggleable() and (hasText(name) or hasContentDescription(name)))
    private fun lastBody(request: String) = synchronized(server.requests) { server.requests.last { it.startsWith(request) } }

    // Aktivitas

    @Test
    fun whileItLoadsAndAfterwards() {
        server.gate = CompletableDeferred()
        open()
        named("Memuat")
        server.gate!!.complete(Unit)
        see("orang minggu ini").shown()
        see("Naik 5").shown()
        assertEquals("Hari ini, 31 orang", reads())
    }

    @Test
    fun onTheFirstDayNothingIsInvented() {
        server.overview = Sample.firstDay(server.overview)
        open()
        see("orang minggu ini")
        see("0").shown()
        compose.waitUntil { reads().endsWith("0 orang") }
    }

    @Test
    fun aRefusalOffersAnotherTry() {
        server.refuse("GET /overview", 500)
        open()
        see("Data nggak bisa dimuat").shown()
        server.refusals.clear()
        tap("Coba lagi")
        see("orang minggu ini").shown()
    }

    @Test
    fun withoutAnAnswerTheLastNumbersStayWithTheirTime() {
        open()
        see("orang minggu ini")
        close()
        server.offline = true
        open()
        see("orang minggu ini").shown()
        compose.waitUntil("since when", 10_000) { compose.onAllNodes(hasText("Gagal dimuat, data", substring = true)).fetchSemanticsNodes().isNotEmpty() }
    }

    @Test
    fun aFingerReadsADay() {
        open()
        line().performTouchInput { swipe(Offset(width * 0.8f, height * 0.6f), Offset(width * 0.3f, height * 0.6f), 300) }
        compose.waitUntil("another day read", 5_000) { !reads().startsWith("Hari ini") }
        compose.waitUntil("back to today", 10_000) { reads().startsWith("Hari ini") }
    }

    @Test
    fun theLineIsReadWithoutSight() {
        open()
        line().performSemanticsAction(SemanticsActions.SetProgress) { it(24f) }
        compose.waitUntil { reads().contains("Ulasan bintang 5") }
        assertTrue(reads(), reads().contains("orang"))
    }

    @Test
    fun aServerThatIsDownLeadsTheScreen() {
        server.overview = Sample.down(server.overview)
        open()
        see("menit mati").shown()
        compose.waitUntil { compose.onAllNodes(hasText("CatatKerja, sejak", substring = true)).fetchSemanticsNodes().isNotEmpty() }
    }

    @Test
    fun pullingAsksAgain() {
        open()
        see("orang minggu ini")
        server.overview = server.overview.copy(headline = server.overview.headline.copy(activeThisWeek = 77))
        see("orang minggu ini").performTouchInput { swipe(center, center + Offset(0f, 1200f), 500) }
        see("77").shown()
    }

    // Satu app

    @Test
    fun oneAppShowsItsParts() {
        open(Destination.App(AppSlug.catatkerja))
        see("dari 60 orang").shown()
        for (part in listOf("Build", "Crash terbanyak", "Kuota Cloudflare", "Ulasan")) see(part).shown()
    }

    @Test
    fun anUnreleasedAppSaysSo() {
        open(Destination.App(AppSlug.awet))
        see("Awet belum rilis").shown()
    }

    // Peringatan, Riwayat

    @Test
    fun alertsAreOpenOrSolved() {
        open(Destination.Alerts)
        see("perlu dilihat").shown()
        see("Tempat foto terisi 84%").shown()
        see("Server hidup lagi").shown()
    }

    @Test
    fun withoutAlertsAllIsCalm() {
        server.alerts = server.alerts.copy(open = emptyList(), closed = emptyList())
        open(Destination.Alerts)
        see("Semua aman").shown()
    }

    @Test
    fun historyIsFilteredAndGoesOn() {
        open(Destination.History)
        see("Toko Contoh dibekukan").shown()
        tap("Otomatis")
        see("Rilis 0.3.0")
        seeNot("Toko Contoh dibekukan")
        tap("Kamu")
        see("Toko Contoh dibekukan")
        seeNot("Rilis 0.3.0")
    }

    @Test
    fun anEmptyHistorySaysSo() {
        server.history = emptyList()
        open(Destination.History)
        see("Belum ada perubahan").shown()
    }

    // Pengaturan

    @Test
    fun aSwitchIsSaved() {
        open(Destination.Settings)
        see("Ulasan bintang 1–3")
        switch("Ulasan bintang 1–3").performScrollTo().performClick()
        asked("PUT /settings")
        assertTrue(server.settings.notifications.lowReview)
        switch("Ulasan bintang 1–3").assertIsOn()
    }

    @Test
    fun aSwitchThatIsRefusedGoesBack() {
        server.refuse("PUT /settings", 500)
        open(Destination.Settings)
        see("Ulasan bintang 1–3")
        switch("Ulasan bintang 1–3").performScrollTo().performClick()
        see("Nggak kesimpan. Server nggak menjawab. Coba lagi.").shown()
        switch("Ulasan bintang 1–3").assertIsOff()
    }

    @Test
    fun aContactIsCheckedBeforeItIsSaved() {
        open(Destination.Settings)
        tap("Instagram")
        see("Simpan kontak")
        type("Nama akun", "bukan nama!")
        tap("Simpan kontak")
        see("Cuma huruf, angka, titik dan garis bawah, paling banyak 30").shown()
        type("Nama akun", "@badry.baru")
        tap("Simpan kontak")
        see("@badry.baru")
        assertEquals("badry.baru", server.settings.contacts.instagram)
    }

    @Test
    fun aNewPasswordNeedsTheOldOneAndACode() {
        open(Destination.Settings)
        tap("Ganti kata sandi")
        see("Kata sandi sekarang")
        type("Kata sandi sekarang", "yang lama sekali")
        type("Kata sandi baru, minimal 12 karakter", "pendek")
        type("Kode 6 angka", "407123")
        submitSheet("Ganti kata sandi")
        see("Minimal 12 karakter").shown()
        type("Kata sandi baru, minimal 12 karakter", "cukup panjang sekarang")
        server.refuse("POST /security/password", 403, "forbidden", "currentPassword", "Kata sandinya salah.")
        submitSheet("Ganti kata sandi")
        asked("POST /security/password")
        see("Kata sandinya salah.").shown()
        server.refusals.clear()
        submitSheet("Ganti kata sandi")
        see("Baru diganti")
    }

    @Test
    fun aDeviceIsRemovedAfterAQuestion() {
        open(Destination.Settings)
        tap("Perangkat yang masuk")
        see("Perangkat ini")
        named("Keluarkan Chrome di Mac").performClick()
        tap("Keluarkan perangkat")
        asked("DELETE /sessions/d2")
    }

    @Test
    fun newRecoveryCodesAreShownOnce() {
        open(Destination.Settings)
        tap("Kode pemulihan")
        see("Buat kode pemulihan baru")
        type("Kata sandi", "kata sandi panjang")
        type("Kode 6 angka", "407123")
        tap("Buat kode baru")
        see("Simpan kode pemulihan").shown()
        tap("Sudah saya simpan")
        seeNot("Simpan kode pemulihan")
    }

    // Situs

    @Test
    fun anAppMovesWithoutADrag() {
        open(Destination.Stories)
        named("Pindahkan CatatSaldo, tempat 2 dari 5").performScrollTo().performClick()
        named("Naikkan CatatSaldo").performClick()
        asked("PUT /site")
        compose.waitUntil("first", 10_000) { server.site.draft.apps.minBy { it.order }.slug == AppSlug.catatsaldo }
        see("Terbitkan 1 perubahan")
    }

    @Test
    fun wordsAreCheckedThenPublished() {
        open(Destination.EditApp(AppSlug.catatsaldo))
        see("Belum ada perubahan")
        type("Judul, bahasa Indonesia", "")
        tap("Terbitkan")
        see("Judulnya belum diisi").shown()
        type("Judul, bahasa Indonesia", "Uangmu rapi")
        tap("Tampil")
        type("Tautan", "http://contoh.id")
        tap("Terbitkan")
        see("Tautannya harus diawali https://").shown()
        type("Tautan", "https://contoh.id/saldo")
        tap("Terbitkan")
        see("Terbitkan 3 perubahan?")
        submitSheet("Terbitkan")
        see("Versi 5 sudah tayang")
        val app = server.site.published!!.apps.first { it.slug == AppSlug.catatsaldo }
        assertEquals("Uangmu rapi", app.title.id)
        assertEquals(SiteApp.Status.shown, app.status)
    }

    @Test
    fun leavingUnpublishedWordsIsAsked() {
        open(Destination.EditApp(AppSlug.catatsaldo))
        see("Belum ada perubahan")
        type("Judul, bahasa Indonesia", "Uangmu rapi")
        back()
        see("Buang perubahanmu?")
        tap("Lanjut ubah")
        see("Uangmu rapi")
        back()
        tap("Buang perubahan")
        see("Aplikasi di situs")
        assertTrue(server.requests.none { it.startsWith("PUT") })
    }

    // Cerita

    @Test
    fun aStoryIsReadArchivedAndBroughtBack() {
        open(Destination.Story("s1"))
        see("Butuh stok yang nyambung antar cabang.").shown()
        asked("""PATCH /stories/s1 {"state":"read"}""")
        tap("Arsipkan")
        see("Cerita diarsipkan")
        assertEquals(StoryState.archived, server.stories.first().state)
        tap("Urungkan")
        asked("PATCH /stories/s1")
        compose.waitUntil("undone", 10_000) { server.stories.first().state == StoryState.read }
    }

    @Test
    fun aStoryIsDeletedAfterAQuestion() {
        open(Destination.Story("s2"))
        tap("Hapus cerita")
        see("Hapus cerita dari Klinik gigi?")
        submitSheet("Hapus cerita")
        see("Cerita dihapus")
        assertTrue(server.stories.none { it.id == "s2" })
        see("Toko bangunan, 3 cabang")
        seeNot("Klinik gigi")
    }

    @Test
    fun aStoryThatIsGoneSaysSo() {
        open(Destination.Story("nggak-ada"))
        see("Data nggak bisa dimuat").shown()
    }

    /** The button of a sheet, which often has the words of what opened it. */
    private fun submitSheet(text: String) {
        val nodes = compose.onAllNodes(hasText(text) and androidx.compose.ui.test.hasClickAction())
        compose.waitUntil { nodes.fetchSemanticsNodes().isNotEmpty() }
        nodes[nodes.fetchSemanticsNodes().size - 1].press()
    }
}
