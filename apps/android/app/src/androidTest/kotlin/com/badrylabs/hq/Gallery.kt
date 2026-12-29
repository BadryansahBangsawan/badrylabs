package com.badrylabs.hq

import android.graphics.Bitmap
import android.os.SystemClock
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.test.platform.app.InstrumentationRegistry
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HistoryItem
import com.badrylabs.hq.lock.Biometrics
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.ThemeMode
import java.io.File
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test

/**
 * Every screen as a picture in light and dark, to lay beside the drawings. Runs only when asked for:
 * `-e gallery phone`, where the word is the folder below the app's own files.
 */
class Gallery : HqTest() {
    private val folder = InstrumentationRegistry.getArguments().getString("gallery")

    // The wide layout has room for the whole sentence.
    private val wide get() = app.resources.configuration.screenWidthDp >= 840
    private val people get() = if (wide) "orang pakai app kamu minggu ini" else "orang minggu ini"
    private val down get() = if (wide) "menit CatatKerja mati" else "menit mati"

    @Before
    fun onlyWhenAsked() = assumeTrue(folder != null)

    private fun shot(name: String, below: Int = 0) {
        val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
        repeat(below) { compose.onAllNodes(isRoot()).onFirst().performTouchInput { swipeUp(height * 0.8f, height * 0.1f) } }
        for (mode in listOf(ThemeMode.Light, ThemeMode.Dark)) {
            app.theme.set(mode)
            compose.waitForIdle()
            // The bars of the system follow a little later.
            SystemClock.sleep(400)
            val file = File(app.getExternalFilesDir(folder), "$name-${if (mode == ThemeMode.Light) "terang" else "gelap"}.png")
            file.outputStream().use { automation.takeScreenshot().compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
        app.theme.set(ThemeMode.Light)
    }

    private fun page(name: String, to: Destination?, text: String, below: Int = 0) {
        open(to)
        see(text)
        shot(name)
        repeat(below) { shot("$name-${it + 2}", below = 1) }
    }

    @Test fun signIn() {
        open(signedIn = false)
        see("Masuk")
        shot("masuk")
        type("Email", "rina@contoh.id")
        type("Kata sandi", "kata sandi panjang")
        tap("Masuk")
        see("Kode autentikator")
        shot("kode-masuk")
        tap("Pakai kode pemulihan")
        see("Kode pemulihan")
        tap("Lanjut")
        shot("kode-pemulihan")
    }

    @Test fun lock() {
        app.finger.enrolled = true
        app.lock.set(true)
        app.lock.leave()
        open()
        see("Halo, Badry")
        shot("buka")
        app.finger.answer(Biometrics.Outcome.Failed)
        see("Belum terbuka. Coba lagi, atau pakai kode autentikator.")
        shot("buka-gagal")
    }

    @Test fun activity() = page("aktivitas", null, people, below = 1)
    @Test fun oneApp() = page("satu-app", Destination.App(AppSlug.catatkerja), "Crash terbanyak", below = 2)
    @Test fun gitHubApp() = page("satu-app-github", Destination.App(AppSlug.pairdraw), "bintang di GitHub")
    @Test fun unreleased() = page("belum-rilis", Destination.App(AppSlug.awet), "Awet belum rilis")
    @Test fun alerts() = page("peringatan", Destination.Alerts, "Sudah beres")
    @Test fun history() = page("riwayat", Destination.History, "Pengaturan disimpan", below = 1)
    @Test fun settings() = page("pengaturan", Destination.Settings, "Telegram", below = 2)
    @Test fun site() = page("situs", Destination.Stories, "Cerita masuk", below = 1)
    @Test fun editor() = page("ubah-aplikasi-di-situs", Destination.EditApp(AppSlug.catatsaldo), "Status", below = 1)
    @Test fun story() = page("cerita", Destination.Story("s1"), "Jawab lewat WhatsApp")
    @Test fun users() = page("pengguna", Destination.Users, "Pengguna belum ada di sini")
    @Test fun announcements() = page("pengumuman", Destination.Announcements, "Pengumuman belum ada di sini")

    @Test fun serverDown() {
        server.overview = Sample.down(server.overview)
        page("server-mati", null, down)
        close()
        page("server-mati-satu-app", Destination.ServerDown(AppSlug.catatkerja, null), down)
    }

    @Test fun firstDay() {
        server.overview = Sample.firstDay(server.overview)
        page("hari-pertama", null, people)
    }

    @Test fun waiting() {
        server.gate = CompletableDeferred()
        open()
        SystemClock.sleep(600)
        shot("memuat")
    }

    @Test fun refused() {
        server.refuse("GET /overview", 500)
        page("gagal", null, "Data nggak bisa dimuat")
    }

    @Test fun offline() {
        open()
        see(people)
        close()
        server.offline = true
        open()
        SystemClock.sleep(1500)
        shot("offline")
    }

    @Test fun nothingYet() {
        server.history = emptyList<HistoryItem>()
        server.alerts = server.alerts.copy(open = emptyList(), closed = emptyList())
        server.stories = emptyList()
        page("riwayat-kosong", Destination.History, "Belum ada perubahan")
        close()
        page("peringatan-aman", Destination.Alerts, "Semua aman")
    }

    @Test fun sheets() {
        open(Destination.Settings)
        tap("Ganti kata sandi")
        see("Kata sandi sekarang")
        shot("ganti-kata-sandi")
    }

    @Test fun publish() {
        open(Destination.EditApp(AppSlug.catatsaldo))
        see("Status")
        tap("Tampil", front = true)
        tap("Terbitkan")
        see("Terbitkan 1 perubahan?")
        shot("terbitkan")
    }
}
