package com.badrylabs.hq

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.badrylabs.hq.api.ActionRequest
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.nav.Destination
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** What the apps say about themselves, one business, its history and its limits. */
class DetailsTest : HqTest() {
    private val toko = Destination.Business("o1")
    private val kerja = Destination.App(AppSlug.catatkerja)

    private fun times(path: String) = synchronized(server.requests) { server.requests.count { it == "GET $path" } }

    /** The day and the number that the bars of an app say to somebody who does not see them. */
    private fun bars(of: String) = named("$of per hari").fetchSemanticsNode().config
    private fun read(of: String, said: String) = compose.waitUntil("$said of $of", 10_000) { bars(of)[SemanticsProperties.StateDescription] == said }

    // One app

    @Test
    fun anAppShowsItsOwnGroups() {
        open(kerja)
        for (part in listOf("Absensi", "Masuk hari ini", "Perlu dilihat", "dari 35 usaha", "Fitur yang dipakai", "14 usaha", "Dari badrylabs.com")) see(part).shown()
        close()
        open(Destination.App(AppSlug.catatsaldo))
        for (part in listOf("Keluarga", "Kembali lagi", "62%", "Dipakai bareng", "Perangkat", "Versi 1.1.0")) see(part).shown()
    }

    @Test
    fun anotherNumberChangesTheBars() {
        open(kerja)
        read("Masuk hari ini", "Hari ini, 31")
        tap("Pulang hari ini")
        read("Pulang hari ini", "Hari ini, 29")
    }

    @Test
    fun whatNeedsALookOpensThoseBusinesses() {
        open(kerja)
        tap("Setup belum selesai")
        see("usaha belum selesai setup").shown()
        see("Toko Sinar Pagi").shown()
        assertTrue(synchronized(server.requests) { server.requests.any { it.startsWith("GET /apps/catatkerja/organizations") } })
        // Off again, everybody is back.
        tap("Semua")
        seeNot("usaha belum selesai setup")
        back()
        see("Perlu dilihat")
    }

    /** From an alert, the list below is still the one the owner left. */
    @Test
    fun whatNeedsALookChangesAListThatIsOpenAlready() {
        open(Destination.Users)
        tap("Usaha")
        see("Warung Bu Ina")
        compose.onNode(hasContentDescription("Peringatan", substring = true)).performClick()
        tap("Tempat foto terisi 84%")
        tap("Setup belum selesai")
        see("usaha belum selesai setup").shown()
        see("Toko Sinar Pagi").shown()
    }

    @Test
    fun numbersFromBeforeSayTheirTime() {
        open(kerja)
        read("Masuk hari ini", "Hari ini, 31")
        close()
        server.refuse("GET /apps/catatkerja/details", 500)
        open(kerja)
        compose.waitUntil("since when", 10_000) { compose.onAllNodes(hasText("Gagal dimuat, data", substring = true)).fetchSemanticsNodes().isNotEmpty() }
        read("Masuk hari ini", "Hari ini, 31")
        server.refusals.clear()
        tap("Coba lagi")
        compose.waitUntil("fresh again", 10_000) { compose.onAllNodes(hasText("Gagal dimuat, data", substring = true)).fetchSemanticsNodes().isEmpty() }
    }

    @Test
    fun anAppThatIsSilentKeepsTheRest() {
        server.refuse("GET /apps/catatkerja/details", 500)
        open(kerja)
        see("Build").shown()
        see("dari 60 orang")
        compose.onAllNodesWithText("Absensi").assertCountEquals(0)
        // Twice by itself, as with every read that a server fails.
        assertEquals(2, times("/apps/catatkerja/details"))
        server.refusals.clear()
        tap("Coba lagi")
        see("Absensi").shown()
        // The numbers of the page were there and are not asked again.
        assertEquals(3, times("/apps/catatkerja/details"))
        assertEquals(1, times("/overview"))
    }

    @Test
    fun whileTheDetailsComeThePageIsThere() {
        server.gate = CompletableDeferred()
        open(kerja)
        named("Memuat")
        server.gate!!.complete(Unit)
        see("Absensi").shown()
    }

    @Test
    fun anAppOnGitHubShowsItsDownloads() {
        open(Destination.App(AppSlug.pairdraw))
        for (part in listOf("unduhan", "Unduhan per versi", "0.22.5", "Per file", "Datang dari", "Issue dan PR", "Belum dibalas", "Build")) see(part).shown()
    }

    // One business

    @Test
    fun aBusinessShowsWhatItUses() {
        open(toko)
        for (part in listOf("Absen hari ini", "Pekerjaan", "2 dari 3", "Karyawan punya akun masuk", "6 dari 10", "1 dari 5", "12 MB")) see(part).shown()
    }

    @Test
    fun aBusinessThatCannotBeReadKeepsWhatTheListKnew() {
        server.refuse("GET /apps/catatkerja/organizations/o1", 503, "app_unavailable", message = "CatatKerja belum bisa dihubungi.")
        open(Destination.Users)
        tap("Usaha")
        tap("Toko Sinar Pagi")
        see("CatatKerja belum bisa dihubungi").shown()
        see("Rina Lestari").shown()
        see("Bekukan usaha").shown()
        // Without its limits there is nothing to change them from.
        compose.onAllNodesWithText("Ubah batas").assertCountEquals(0)
        server.refusals.clear()
        tap("Coba lagi")
        see("Ubah batas").shown()
    }

    @Test
    fun theHistoryIsReadPageByPage() {
        open(toko)
        see("Bekukan usaha")
        assertEquals(0, synchronized(server.requests) { server.requests.count { "/events" in it } })
        tap("Riwayat")
        see("Mengoreksi absen").shown()
        see("Tanpa nama").shown()
        // What can be done with the business is not part of what happened.
        compose.onAllNodesWithText("Bekukan usaha").assertCountEquals(0)
        see("1–20 dari 44").shown()
        named("Halaman berikutnya").press()
        see("21–40 dari 44").shown()
        seeNot("Mengoreksi absen")
        named("Halaman sebelumnya").press()
        see("Mengoreksi absen").shown()
        // Another look starts at the newest.
        named("Halaman berikutnya").press()
        see("21–40 dari 44").shown()
        tap("Ringkas")
        see("Bekukan usaha").shown()
        tap("Riwayat")
        see("Mengoreksi absen").shown()
    }

    @Test
    fun turningThePhoneKeepsThePlaceInTheHistory() {
        open(toko)
        tap("Riwayat")
        see("1–20 dari 44").performScrollTo()
        scenario.recreate()
        see("1–20 dari 44")
        compose.waitForIdle()
        see("1–20 dari 44").assertIsDisplayed()
        // What was there stays when the next page does not come, with its time.
        server.refuse("GET /apps/catatkerja/organizations/o1/events", 500)
        named("Halaman berikutnya").press()
        compose.waitUntil("since when", 10_000) { compose.onAllNodes(hasText("Gagal dimuat, data", substring = true)).fetchSemanticsNodes().isNotEmpty() }
    }

    @Test
    fun aHistoryWithoutAnythingOrAnAnswer() {
        server.events = emptyList()
        open(toko)
        tap("Riwayat")
        see("Belum ada yang tercatat di usaha ini.").shown()
        close()
        app.control.forget()
        server.refuse("GET /apps/catatkerja/organizations/o1/events", 500)
        open(toko)
        tap("Riwayat")
        see("Server badry.labs belum menjawab.").shown()
        server.events = SampleDetails.events()
        server.refusals.clear()
        tap("Coba lagi")
        see("Mengoreksi absen").shown()
    }

    @Test
    fun theLimitsAreChangedAndShown() {
        open(toko)
        tap("Ubah batas")
        see("Kode autentikator")
        type("Paling banyak karyawan", "0")
        type("Kode 6 angka", "123456")
        tap("Ubah batas", front = true)
        see("Isi angka 1 sampai 100.000").shown()
        assertEquals(0, server.actions.size)
        type("Paling banyak karyawan", "25")
        type("Paling banyak cabang", "8")
        tap("Ubah batas", front = true)
        see("Batasnya sudah diubah").shown()
        assertEquals(OpsAction.SetLimits("o1", 25, 8), HqJson.decodeFromString<ActionRequest>(server.actions.single().second).action)
        assertEquals(OpsOrganizationDetail.Limits(25, 8), server.limits["o1"])
        see("6 dari 25").shown()
        see("1 dari 8").shown()
    }

    @Test
    fun theBarsAreReadWithoutSight() {
        open(kerja)
        read("Masuk hari ini", "Hari ini, 31")
        compose.runOnUiThread { bars("Masuk hari ini")[SemanticsActions.SetProgress].action!!(23f) }
        compose.waitUntil("another day", 10_000) { bars("Masuk hari ini")[SemanticsProperties.StateDescription].endsWith(", 27") }
    }
}
