package com.badrylabs.hq

import android.content.pm.ActivityInfo
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.lifecycle.Lifecycle
import com.badrylabs.hq.api.ActionRequest
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.OpsAccount
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.nav.Destination
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pengguna, Usaha, what can be done with them, and Pengumuman. */
class ControlTest : HqTest() {
    private val kerja = OpsAppSlug.catatkerja
    private val rina = Destination.Person(kerja, "u1")
    private val toko = Destination.Business("o1")
    private val sent get() = synchronized(server.actions) { server.actions.toList() }
    private val lastSent get() = HqJson.decodeFromString<ActionRequest>(sent.last().second)

    private fun openBusinesses() {
        open(Destination.Users)
        tap("Usaha")
    }

    private fun code(text: String = "123456") = type("Kode 6 angka", text)

    /** Everybody who is on screen with this text in a field of the server's requests. */
    private fun questions(path: String) = synchronized(server.requests) { server.requests.filter { it.startsWith("GET $path") } }

    private fun openDeed(to: Destination, label: String) {
        open(to)
        tap(label)
        see("Kode autentikator")
    }

    /** Sends what the sheet asks for: its button has the words of the row behind it. */
    private fun go(label: String) = tap(label, front = true)

    private fun sentOnce(action: OpsAction, name: String? = null) {
        assertEquals(1, sent.size)
        assertEquals(ActionRequest(action, "123456", name), lastSent)
    }

    // The lists

    @Test
    fun peopleAndBusinessesWithTheirNumbers() {
        openBusinesses()
        see("Toko Sinar Pagi").shown()
        see("6 karyawan · Hari ini").shown()
        see("Beku 1").shown()
        tap("Pengguna")
        see("Rina Lestari").shown()
        see("Pemilik · Toko Sinar Pagi").shown()
        tap("Nonaktif 1")
        see("Lama Pergi").shown()
        seeNot("Rina Lestari")
    }

    @Test
    fun everyAppHasAPartOfItsOwnAndOneThatFailsLeavesTheOther() {
        server.refuse("GET /apps/catatsaldo/accounts", 503, "app_unavailable", message = "CatatSaldo belum bisa dihubungi.")
        open(Destination.Users)
        tap("Pengguna")
        see("Rina Lestari").shown()
        see("tanpa CatatSaldo").shown()
        see("CatatSaldo belum bisa dihubungi").shown()
        server.refusals.clear()
        tap("Coba lagi")
        see("Maya Kusuma").shown()
        see("Lihat semua 59")
    }

    @Test
    fun anAppWithoutAccountsSaysSoAndCatatSaldoHasNoBusinesses() {
        open()
        named("CatatSaldo").performClick()
        see("dari 60 orang")
        named("Pengguna").performClick()
        see("Maya Kusuma").shown()
        compose.onAllNodesWithText("Usaha").fetchSemanticsNodes().let { assertTrue(it.isEmpty()) }
        named("Pairdraw").performClick()
        see("Pairdraw nggak punya akun").shown()
    }

    @Test
    fun theSearchWaitsWhileTypingAndSaysWhenNobodyFits() {
        openBusinesses()
        see("Toko Sinar Pagi")
        val before = questions("/apps/catatkerja/organizations").size
        for (text in listOf("B", "Be", "Ben", "Beng")) type("Cari nama usaha", text)
        see("usaha cocok")
        see("Bengkel Maju Terus").shown()
        seeNot("Toko Sinar Pagi")
        assertTrue(questions("/apps/catatkerja/organizations").size - before < 4)
        type("Cari nama usaha", "Zzz")
        see("Nggak ada “Zzz”").shown()
        tap("Hapus pencarian")
        see("Toko Sinar Pagi").shown()
    }

    @Test
    fun scrollingBringsEveryoneOfTwelveHundred() {
        server.people = server.people + (kerja to List(1200) { server.people.getValue(kerja)[1].copy(id = "n$it", name = "Nomor $it") })
        open()
        named("CatatKerja").performClick()
        see("dari 60 orang")
        named("Pengguna").performClick()
        tap("Pengguna")
        see("1.200").shown()
        val list = compose.onAllNodes(hasScrollToIndexAction()).onFirst()
        for (row in listOf("Nomor 15", "Nomor 35", "Nomor 55", "Nomor 75")) {
            compose.waitUntil(row, 10_000) { runCatching { list.performScrollToNode(hasText(row)) }.isSuccess }
        }
        // Page by page, and not one more than was looked at.
        assertTrue(questions("/apps/catatkerja/accounts").size <= 7)
    }

    @Test
    fun withoutAnAnswerItSaysWhatIsWrong() {
        server.refuse("GET /apps/catatkerja/organizations", 503, "app_unavailable", message = "CatatKerja belum disambungkan.")
        openBusinesses()
        see("CatatKerja belum disambungkan").shown()
        see("Daftarnya muncul di sini begitu tersambung.").shown()
        server.refuse("GET /apps/catatkerja/organizations", 500)
        tap("Coba lagi")
        see("Data nggak bisa dimuat").shown()
        server.refusals.clear()
        tap("Coba lagi")
        see("Toko Sinar Pagi").shown()
    }

    @Test
    fun nobodyYetIsNotAFault() {
        server.businesses = emptyList()
        openBusinesses()
        see("Belum ada usaha").shown()
    }

    /** Names of people are never on the phone when nobody is there to answer. */
    @Test
    fun offlineThereIsNoListFromBefore() {
        openBusinesses()
        see("Toko Sinar Pagi")
        close()
        app.control.forget()
        server.offline = true
        open(Destination.Users)
        see("Data nggak bisa dimuat").shown()
        seeNot("Toko Sinar Pagi")
        for (file in app.dataDir.walk().filter { it.isFile && it.length() < 20_000_000 }) {
            val text = file.readText(Charsets.ISO_8859_1)
            for (name in listOf("Toko Sinar Pagi", "Rina Lestari", "rina@contoh.id")) assertFalse("$name in $file", name in text)
        }
    }

    // The details

    @Test
    fun aPersonHasALinkAndAWayBack() {
        open(rina)
        see("Rina Lestari").shown()
        see("rina@contoh.id").shown()
        see("Masuk terakhir").shown()
        scenario.recreate()
        see("Keluarkan dari semua perangkat").shown()
        back()
        see("Andi Wijaya").shown()
    }

    @Test
    fun aBusinessOpensItsPeopleAndBackReturnsToIt() {
        openBusinesses()
        tap("Toko Sinar Pagi")
        tap("Lihat 6 karyawan")
        see("orang di Toko Sinar Pagi").shown()
        val chip = named("Semua pengguna, bukan cuma Toko Sinar Pagi").fetchSemanticsNode()
        assertTrue("room for the name: ${chip.size}", chip.size.width > 120 * app.resources.displayMetrics.density)
        see("Andi Wijaya").shown()
        seeNot("Dewi Anggraini")
        tap("Andi Wijaya")
        see("andi@contoh.id").shown()
        back()
        see("orang di Toko Sinar Pagi")
        back()
        see("Bekukan usaha")
        back()
        see("Bengkel Maju Terus").shown()
    }

    @Test
    fun somebodyWhoIsGoneIsSaidToBeGone() {
        open(Destination.Person(kerja, "nobody"))
        see("Pengguna ini nggak ketemu. Mungkin sudah dihapus.").shown()
        tap("Balik ke daftar")
        see("Andi Wijaya")
    }

    // The actions

    @Test
    fun aBusinessIsFrozenAndActivated() {
        openDeed(toko, "Bekukan usaha")
        see("6 karyawan nggak bisa masuk sampai kamu aktifkan lagi. Data absen dan gaji tetap ada.").shown()
        type("Ketik nama usahanya", "Toko Sinar Pagi")
        code()
        go("Bekukan usaha")
        see("Usahanya dibekukan").shown()
        sentOnce(OpsAction.FreezeOrganization("o1"), "Toko Sinar Pagi")
        // Nobody in a frozen business can read one.
        seeNot("Kirim pengumuman")
        tap("Aktifkan usaha")
        see("Aktifkan Toko Sinar Pagi?")
        code("654321")
        go("Aktifkan usaha")
        see("Usahanya aktif lagi").shown()
        assertEquals(OpsAction.ActivateOrganization("o1"), lastSent.action)
        assertEquals(2, sent.map { it.first }.toSet().size)
    }

    @Test
    fun anActiveBusinessIsFrozenBeforeItIsDeleted() {
        open(toko)
        tap("Hapus usaha")
        see("Bekukan Toko Sinar Pagi dulu").shown()
        tap("Bekukan usaha", front = true)
        see("Bekukan Toko Sinar Pagi?").shown()
        assertEquals(0, sent.size)
    }

    @Test
    fun aFrozenBusinessIsDeletedAndLeavesTheList() {
        server.businesses = server.businesses.map { if (it.id == "o1") it.copy(status = OpsOrganization.Status.frozen) else it }
        openDeed(toko, "Hapus usaha")
        type("Ketik nama usahanya", "Toko Sinar Pagi")
        code()
        go("Hapus usaha")
        see("Toko Sinar Pagi dihapus").shown()
        see("Bengkel Maju Terus").shown()
        seeNot("Toko Sinar Pagi")
        sentOnce(OpsAction.DeleteOrganization("o1"), "Toko Sinar Pagi")
    }

    @Test
    fun aPersonIsSignedOut() {
        openDeed(rina, "Keluarkan dari semua perangkat")
        code()
        go("Keluarkan dari semua perangkat")
        see("Sudah keluar dari semua perangkat").shown()
        sentOnce(OpsAction.SignOutAccount("u1"))
    }

    @Test
    fun aPersonGetsALinkForANewPassword() {
        openDeed(rina, "Kirim tautan ganti sandi")
        see("Tautannya dikirim ke rina@contoh.id.").shown()
        code()
        go("Kirim tautan ganti sandi")
        see("Tautan ganti sandi dikirim").shown()
        sentOnce(OpsAction.SendPasswordReset("u1"))
    }

    @Test
    fun aPersonIsDisabledAndEnabled() {
        openDeed(rina, "Nonaktifkan akun")
        type("Ketik namanya", "Rina Lestari")
        code()
        go("Nonaktifkan akun")
        see("Akunnya dinonaktifkan").shown()
        sentOnce(OpsAction.DisableAccount("u1"), "Rina Lestari")
        tap("Aktifkan akun")
        see("Aktifkan akun Rina Lestari?")
        code("654321")
        go("Aktifkan akun")
        see("Akunnya aktif lagi").shown()
        assertEquals(OpsAccount.Status.active, server.people.getValue(kerja).first().status)
    }

    @Test
    fun aPersonWithoutABusinessIsDeleted() {
        openDeed(Destination.Person(kerja, "u6"), "Hapus akun")
        type("Ketik namanya", "Bagas Tanpa Usaha")
        code()
        go("Hapus akun")
        see("Akun Bagas Tanpa Usaha dihapus").shown()
        sentOnce(OpsAction.DeleteAccount("u6"), "Bagas Tanpa Usaha")
    }

    @Test
    fun aDoubleTapSendsOnce() {
        server.actionGate = CompletableDeferred()
        openDeed(rina, "Keluarkan dari semua perangkat")
        code()
        compose.waitForIdle()
        val button = compose.onAllNodes(hasText("Keluarkan dari semua perangkat") and androidx.compose.ui.test.hasClickAction()).onLast()
        button.press()
        see("Lagi dikeluarkan…").assertIsNotEnabled()
        compose.onAllNodesWithText("Lagi dikeluarkan…").onFirst().performClick()
        // Nor does back close it over a request that is on its way.
        backOnSheet()
        see("Lagi dikeluarkan…")
        server.actionGate!!.complete(Unit)
        see("Sudah keluar dari semua perangkat").shown()
        assertEquals(1, sent.size)
    }

    @Test
    fun aLostAnswerIsNotKnownAndTheSameRequestGoesAgain() {
        server.lost = 1
        openDeed(toko, "Bekukan usaha")
        type("Ketik nama usahanya", "Toko Sinar Pagi")
        code()
        go("Bekukan usaha")
        see("Hasilnya belum diketahui").shown()
        see("CatatKerja nggak menjawab, jadi bisa sudah jalan, bisa juga belum. Aman dicoba lagi: nggak akan jalan dua kali.").shown()
        assertEquals(1, sent.size)
        // Turned and left alone meanwhile, it is still the same request.
        scenario.recreate()
        see("Hasilnya belum diketahui")
        server.refuse("POST /apps/catatkerja/actions", 503, "app_unavailable")
        tap("Coba lagi", front = true)
        compose.waitUntil("sent again", 10_000) { sent.size == 2 }
        see("Hasilnya belum diketahui")
        server.refusals.clear()
        tap("Coba lagi", front = true)
        see("Usahanya dibekukan").shown()
        assertEquals(3, sent.size)
        assertEquals(1, sent.toSet().size)
        assertEquals(1, server.carriedOut.size)
    }

    /** The list is asked again and no longer has the business, which must not take the question along. */
    @Test
    fun aDeletionWithoutAnAnswerStaysOpen() {
        server.lost = 1
        server.businesses = server.businesses.map { if (it.id == "o1") it.copy(status = OpsOrganization.Status.frozen) else it }
        openDeed(toko, "Hapus usaha")
        type("Ketik nama usahanya", "Toko Sinar Pagi")
        code()
        go("Hapus usaha")
        see("Hasilnya belum diketahui").shown()
        see("Usaha ini nggak ketemu. Mungkin sudah dihapus.")
        see("Hasilnya belum diketahui").shown()
        tap("Coba lagi", front = true)
        see("Toko Sinar Pagi dihapus").shown()
        assertEquals(2, sent.size)
        assertEquals(1, server.carriedOut.size)
    }

    @Test
    fun aWrongNameStopsItHereAndAtTheServer() {
        openDeed(toko, "Bekukan usaha")
        type("Ketik nama usahanya", "Toko Lain")
        code()
        go("Bekukan usaha")
        see("Belum sama dengan namanya").shown()
        assertEquals(0, sent.size)
        server.refuse("POST /apps/catatkerja/actions", 400, "invalid_request", "confirmName")
        type("Ketik nama usahanya", "Toko Sinar Pagi")
        go("Bekukan usaha")
        asked("POST /apps/catatkerja/actions")
        see("Namanya di CatatKerja sekarang beda. Cek lagi.").shown()
    }

    @Test
    fun aWrongCodeAsksForTheNextOneUnderTheSameKey() {
        openDeed(rina, "Keluarkan dari semua perangkat")
        code("123")
        go("Keluarkan dari semua perangkat")
        see("Kodenya harus 6 angka").shown()
        server.refuse("POST /apps/catatkerja/actions", 403, "totp_required", "totp")
        code()
        go("Keluarkan dari semua perangkat")
        see("Kodenya salah atau sudah dipakai. Tunggu kode berikutnya, lalu ketik yang baru.").shown()
        server.refusals.clear()
        code("654321")
        go("Keluarkan dari semua perangkat")
        see("Sudah keluar dari semua perangkat").shown()
        assertEquals(2, sent.size)
        assertEquals(1, sent.map { it.first }.toSet().size)
    }

    @Test
    fun everyRefusalSaysWhatToDo() {
        val refusals = listOf(
            Triple(404, "not_found", "Sudah nggak ada di CatatKerja. Daftarnya lagi dimuat ulang."),
            Triple(409, "conflict", "Keadaannya sudah berubah. Lihat lagi datanya sebelum mencoba lagi."),
            Triple(422, "invalid_request", "CatatKerja yang sekarang jalan belum bisa ini. Perbarui servernya dulu."),
            Triple(429, "rate_limited", "CatatKerja lagi membatasi permintaan. Tunggu sebentar, lalu ulangi."),
            Triple(403, "forbidden", "CatatKerja nggak mengenali hq. Cek kunci penghubungnya di server."),
        )
        open(rina)
        for ((status, error, words) in refusals) {
            server.refuse("POST /apps/catatkerja/actions", status, error)
            tap("Keluarkan dari semua perangkat")
            code()
            go("Keluarkan dari semua perangkat")
            see(words).shown()
            see("Nggak bisa dijalankan").shown()
            tap("Tutup", front = true)
            seeNot("Nggak bisa dijalankan")
        }
        assertEquals(refusals.size, sent.map { it.first }.toSet().size)
    }

    /** The code comes from another app, so the sheet has to be there when the owner returns. */
    @Test
    fun theSheetWaitsWhileTheOwnerFetchesACode() {
        openDeed(toko, "Bekukan usaha")
        type("Ketik nama usahanya", "Toko Sinar Pagi")
        app.finger.enrolled = true
        app.lock.set(true)
        scenario.moveToState(Lifecycle.State.CREATED)
        app.lock.leave()
        scenario.moveToState(Lifecycle.State.RESUMED)
        see("Halo, Badry")
        compose.waitForIdle()
        app.finger.answer(com.badrylabs.hq.lock.Biometrics.Outcome.Opened)
        see("Bekukan Toko Sinar Pagi?").shown()
        scenario.recreate()
        see("Bekukan Toko Sinar Pagi?").shown()
        code()
        go("Bekukan usaha")
        see("Usahanya dibekukan").shown()
        sentOnce(OpsAction.FreezeOrganization("o1"), "Toko Sinar Pagi")
    }

    @Test
    fun backClosesTheSheetFirst() {
        openDeed(rina, "Keluarkan dari semua perangkat")
        backOnSheet()
        seeNot("Kode autentikator")
        see("rina@contoh.id").shown()
        assertEquals(0, sent.size)
    }

    // Announcements

    private fun write(title: String = "Server dirawat", body: String = "Minggu dini hari.") {
        type("Judul", title)
        type("Isi", body)
    }

    @Test
    fun anAnnouncementGoesToThoseWhoWereChosen() {
        open(Destination.Announcements)
        see("orang akan menerima").shown()
        see("Kirim ke 59 orang")
        see("Versi 0.3.0 sudah bisa diunduh")
        tap("Pemilik")
        tap("Kirim ke 2 orang")
        see("Judulnya belum diisi").shown()
        see("Isinya belum diisi").shown()
        write()
        tap("Kirim ke 2 orang")
        see("Kirim ke 2 orang?").shown()
        see("“Server dirawat” masuk ke kotak masuk CatatKerja dan nggak bisa ditarik lagi.").shown()
        code()
        go("Kirim ke 2 orang")
        see("Pengumuman terkirim ke 2 orang").shown()
        sentOnce(OpsAction.SendAnnouncement("Server dirawat", "Minggu dini hari.", OpsAction.Audience.owner))
        seeNot("Minggu dini hari.")
        see("Server dirawat").shown()
    }

    @Test
    fun wordsThatAreTooLongAreCounted() {
        open(Destination.Announcements)
        see("Kirim ke 59 orang")
        write(title = "a".repeat(1000))
        compose.waitUntil("the limit", 10_000) { compose.onAllNodesWithText("Kepanjangan", substring = true).fetchSemanticsNodes().isNotEmpty() }
        tap("Kirim ke 59 orang")
        compose.waitForIdle()
        assertTrue(compose.onAllNodesWithText("Kode autentikator").fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun theDraftOutlivesTheAppAndABusinessHasItsOwn() {
        open(Destination.Announcements)
        see("orang akan menerima")
        write()
        close()
        open(Destination.Announce("o1"))
        see("Cuma Toko Sinar Pagi").shown()
        see("Kirim ke 2 orang")
        seeNot("Minggu dini hari.")
        write("Khusus toko", "Cuma kalian.")
        tap("Kirim ke 2 orang")
        see("“Khusus toko” masuk ke kotak masuk Toko Sinar Pagi di CatatKerja dan nggak bisa ditarik lagi.").shown()
        code()
        go("Kirim ke 2 orang")
        see("Pengumuman terkirim ke 2 orang").shown()
        sentOnce(OpsAction.SendAnnouncement("Khusus toko", "Cuma kalian.", OpsAction.Audience.all, "o1"))
        close()
        open(Destination.Announcements)
        see("Minggu dini hari.").shown()
    }

    @Test
    fun anAnnouncementWithoutAnAnswerGoesOutOnceHoweverOftenItIsSent() {
        server.lost = 1
        open(Destination.Announcements)
        see("Kirim ke 59 orang")
        write()
        tap("Kirim ke 59 orang")
        code()
        go("Kirim ke 59 orang")
        see("Hasilnya belum diketahui").shown()
        tap("Tutup", front = true)
        seeNot("Hasilnya belum diketahui")
        close()
        open(Destination.Announcements)
        see("Minggu dini hari.")
        tap("Kirim ke 59 orang")
        see("Kiriman sebelumnya belum ada jawabannya. Yang ini nyambung ke situ, jadi nggak terkirim dua kali.").shown()
        code("654321")
        go("Kirim ke 59 orang")
        see("Pengumuman terkirim ke 59 orang").shown()
        assertEquals(2, sent.size)
        assertEquals(1, server.carriedOut.size)
    }

    @Test
    fun anAppWithoutAnInboxSaysSo() {
        open()
        named("CatatSaldo").performClick()
        see("dari 60 orang")
        named("Pengumuman").performClick()
        see("CatatSaldo belum bisa menerima pengumuman").shown()
    }

    @Test
    fun anUnknownEndIsMarkedInTheHistory() {
        open(Destination.History)
        see("Menonaktifkan akun: hasil belum diketahui").shown()
    }

    @Test
    fun lyingOnItsSideTheSheetIsStillUsable() {
        open(rina)
        see("rina@contoh.id")
        scenario.onActivity { it.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE }
        tap("Keluarkan dari semua perangkat")
        code()
        go("Keluarkan dari semua perangkat")
        see("Sudah keluar dari semua perangkat").shown()
    }
}
