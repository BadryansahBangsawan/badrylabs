package com.badrylabs.hq

import androidx.compose.ui.test.assertIsNotEnabled
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.update.Trouble
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Test

/** From the word on the first page to the file in the hands of the phone. */
class UpdateTest : HqTest() {
    private val notes = listOf("Rincian per usaha", "Batas bisa diubah")
    private fun handed(times: Int) = compose.waitUntil("handed over $times times", 10_000) { app.phone.installed.size == times }

    @Test
    fun theFirstPageOffersTheNextVersionAndOneTapInstallsIt() {
        server.release("1.1.0", notes)
        server.fileGate = CompletableDeferred()
        open()
        tap("Versi 1.1.0 sudah ada")
        for (note in notes) see(note).shown()
        tap("Pasang")
        see("Mengunduh 50%").shown()
        // Going back does not stop it.
        back()
        see("Versi 1.1.0 sudah ada")
        server.fileGate!!.complete(Unit)
        handed(1)
        assertEquals(server.file.size, app.phone.installed.single())
    }

    @Test
    fun withoutANewerVersionThePageIsQuietAndTheSettingsSayWhichOneThisIs() {
        open()
        see("orang minggu ini")
        seeNot("Versi 1.1.0 sudah ada")
        close()
        open(Destination.Settings)
        tap("Versi ${BuildConfig.VERSION_NAME}")
        see("Sudah versi terbaru").shown()
        server.release("1.1.0", notes)
        tap("Cek lagi")
        see("Pasang").shown()
    }

    @Test
    fun aBuildThatIsTooOldCanOnlyBeUpdatedAlsoWhenSignedOut() {
        server.release("1.1.0", notes, minimum = 1_000)
        open(signedIn = false)
        see("Versi ini sudah lama").shown()
        see(notes.first()).shown()
        seeNot("Kata sandi")
        tap("Pasang")
        handed(1)
    }

    @Test
    fun aRefusedCallAsksForTheNextVersion() {
        server.release("1.1.0", notes)
        server.refuse("GET /overview", 426, "upgrade_required")
        // The limit is told as well, so the answer about the version does not open the app again.
        server.releases = server.releases.copy(minimum = 1_000)
        open()
        see("Versi ini sudah lama").shown()
        see(notes.first()).shown()
    }

    @Test
    fun whatStandsInTheWayIsSaidAndCanBeTriedAgain() {
        server.release("1.1.0", notes)
        open(Destination.Update)
        app.phone.answer = Trouble.Declined
        tap("Pasang")
        see("Belum dipasang. Versi yang sekarang tetap jalan.").shown()
        server.offline = true
        app.phone.answer = null
        // The file is here already, so this needs no network.
        tap("Coba lagi")
        handed(2)
        see("Memasang…").assertIsNotEnabled()
        assertEquals(1, synchronized(server.requests) { server.requests.count { "release/1000" in it } })
    }

    @Test
    fun thePhoneIsAskedForItsPermissionOnce() {
        server.release("1.1.0", notes)
        app.phone.allows = false
        open(Destination.Update)
        tap("Pasang")
        see("Buka izinnya").shown()
        assertEquals(0, app.phone.installed.size)
        // The owner says yes in the settings and comes back.
        scenario.moveToState(androidx.lifecycle.Lifecycle.State.STARTED)
        app.phone.allows = true
        scenario.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED)
        handed(1)
    }
}
