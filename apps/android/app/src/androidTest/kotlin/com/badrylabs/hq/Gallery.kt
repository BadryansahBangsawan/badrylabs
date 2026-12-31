package com.badrylabs.hq

import android.graphics.Bitmap
import android.os.SystemClock
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeWithVelocity
import androidx.test.platform.app.InstrumentationRegistry
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HistoryItem
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.lock.Biometrics
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.ThemeMode
import com.badrylabs.hq.update.Trouble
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
        // Without a fling, so no part of the page is skipped.
        repeat(below) { compose.onAllNodes(isRoot()).onFirst().performTouchInput { swipeWithVelocity(Offset(centerX, height * 0.85f), Offset(centerX, height * 0.15f), endVelocity = 0f) } }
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

    @Test fun update() {
        server.release("1.1.0", listOf("Rincian per aplikasi dan per usaha", "Batas usaha bisa diubah dari HP", "Aplikasi memperbarui dirinya sendiri"))
        open()
        see("Versi 1.1.0 sudah ada")
        shot("versi-baru-ada")
        tap("Versi 1.1.0 sudah ada")
        see("Pasang")
        shot("pembaruan")
        server.fileGate = CompletableDeferred()
        tap("Pasang")
        see("Mengunduh 50%")
        shot("pembaruan-mengunduh")
        app.phone.answer = Trouble.Damaged
        server.fileGate!!.complete(Unit)
        see("Coba lagi")
        shot("pembaruan-gagal")
        app.phone.allows = false
        tap("Coba lagi")
        see("Buka izinnya")
        shot("pembaruan-izin")
        back()
        open(Destination.Settings)
        see("Aplikasi ini")
        shot("pengaturan-versi", below = 3)
    }

    @Test fun tooOld() {
        server.release("1.1.0", listOf("Rincian per aplikasi dan per usaha"), minimum = 1_000)
        page("versi-lama", null, "Versi ini sudah lama")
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
    @Test fun oneApp() = page("rincian-catatkerja", Destination.App(AppSlug.catatkerja), "Perlu dilihat", below = 3)
    @Test fun familyApp() = page("rincian-catatsaldo", Destination.App(AppSlug.catatsaldo), "Kembali lagi", below = 3)
    @Test fun gitHubApp() = page("rincian-pairdraw", Destination.App(AppSlug.pairdraw), "Datang dari", below = 3)

    @Test fun silentApp() {
        server.details = server.details.mapValues { (_, each) -> each.copy(sections = null, silent = true, repo = null) }
        page("rincian-app-diam", Destination.App(AppSlug.catatkerja), "CatatKerja belum menjawab.", below = 1)
        close()
        page("rincian-github-kosong", Destination.App(AppSlug.pairdraw), "Rincian dari GitHub belum ada.", below = 1)
    }
    @Test fun unreleased() = page("belum-rilis", Destination.App(AppSlug.awet), "Awet belum rilis")
    @Test fun alerts() = page("peringatan", Destination.Alerts, "Sudah beres")
    @Test fun history() = page("riwayat", Destination.History, "Pengaturan disimpan", below = 1)
    @Test fun settings() = page("pengaturan", Destination.Settings, "Telegram", below = 2)
    @Test fun site() = page("situs", Destination.Stories, "Cerita masuk", below = 1)
    @Test fun editor() = page("ubah-aplikasi-di-situs", Destination.EditApp(AppSlug.catatsaldo), "Status", below = 1)
    @Test fun story() = page("cerita", Destination.Story("s1"), "Jawab lewat WhatsApp")
    @Test fun businesses() {
        open(Destination.Users)
        named("CatatKerja").performClick()
        tap("Usaha")
        // Lying on its side, the phone has the rows below the fold.
        see("35")
        shot("usaha")
    }

    @Test fun person() = page("detail-pengguna", Destination.Person(OpsAppSlug.catatkerja, "u1"), "rina@contoh.id")
    @Test fun business() {
        page("rincian-usaha-ringkas", Destination.Business("o1"), "Bekukan usaha", below = 1)
        close()
        open(Destination.Business("o1"))
        see("Bekukan usaha")
        tap("Riwayat")
        see("Mengoreksi absen")
        shot("rincian-usaha-riwayat")
    }

    @Test fun limits() {
        open(Destination.Business("o1"))
        tap("Ubah batas")
        see("Kode autentikator")
        shot("ubah-batas")
        type("Paling banyak karyawan", "0")
        type("Kode 6 angka", "407123")
        tap("Ubah batas", front = true)
        see("Isi angka 1 sampai 100.000")
        shot("ubah-batas-salah")
    }

    /** Everything at its longest, in the largest letters most people take. */
    @Test fun largeLetters() {
        shell("settings put system font_scale 1.5")
        try {
            val long = "Perkumpulan Pedagang Pasar Induk Kramat Jati dan Sekitarnya Cabang Kedua Belas"
            server.businesses = server.businesses.map { it.copy(name = long, ownerName = long, employees = 1_234_567) }
            server.events = server.events.map { it.copy(actorName = long, label = "Mengubah ongkos pekerjaan yang sudah dibayar") }
            page("besar-app", Destination.App(AppSlug.catatkerja), "Perlu dilihat", below = 2)
            close()
            page("besar-github", Destination.App(AppSlug.pairdraw), "Datang dari", below = 1)
            close()
            page("besar-usaha", Destination.Business("o1"), "Bekukan usaha", below = 1)
            tap("Riwayat")
            see("Mengubah ongkos pekerjaan yang sudah dibayar")
            shot("besar-riwayat")
        } finally {
            shell("settings put system font_scale 1.0")
        }
    }

    @Test fun english() {
        val name = app.packageName
        shell("cmd locale set-app-locales $name --locales en")
        try {
            page("en-app", Destination.App(AppSlug.catatkerja), "Needs a look", below = 2)
            close()
            page("en-saldo", Destination.App(AppSlug.catatsaldo), "Devices", below = 2)
            close()
            page("en-github", Destination.App(AppSlug.pairdraw), "Came from", below = 1)
            close()
            page("en-usaha", Destination.Business("o1"), "Freeze business", below = 1)
        } finally {
            shell("cmd locale set-app-locales $name --locales id")
        }
    }

    @Test fun silentBusiness() {
        server.refuse("GET /apps/catatkerja/organizations/o1", 503, "app_unavailable", message = "CatatKerja belum bisa dihubungi.")
        open(Destination.Users)
        tap("Usaha")
        tap("Toko Sinar Pagi")
        see("CatatKerja belum bisa dihubungi")
        shot("rincian-usaha-diam")
    }

    @Test fun lookedFor() {
        open(Destination.App(AppSlug.catatkerja))
        tap("Setup belum selesai")
        see("usaha belum selesai setup")
        shot("usaha-setup-belum-selesai")
    }
    @Test fun employees() = page("karyawan-usaha", Destination.BusinessPeople("o1"), "Andi Wijaya")

    @Test fun users() {
        open(Destination.Users)
        see("Lihat semua 59")
        shot("pengguna-semua")
        named("CatatKerja").performClick()
        seeNot("Lihat semua 59")
        see("Rina Lestari")
        shot("pengguna")
        type("Cari nama atau email", "Zzz")
        see("Nggak ada “Zzz”")
        shot("cari-kosong")
    }

    @Test fun announcements() {
        open(Destination.Announcements)
        see("Versi 0.3.0 sudah bisa diunduh")
        type("Judul", "Server dirawat Minggu dini hari")
        type("Isi", "Minggu, 3 Januari jam 01.00–02.00 WIB server kami rawat sebentar. Absen tetap tersimpan di HP dan terkirim setelahnya.")
        // The keyboard goes, the page stays.
        backOnSheet()
        shot("pengumuman")
        tap("Kirim ke 59 orang")
        see("Kode autentikator")
        shot("pengumuman-konfirmasi")
    }

    @Test fun freeze() {
        open(Destination.Business("o1"))
        tap("Bekukan usaha")
        see("Kode autentikator")
        shot("bekukan")
        type("Ketik nama usahanya", "Toko Sinar Pagi")
        type("Kode 6 angka", "407")
        shot("bekukan-diisi")
        server.lost = 1
        type("Kode 6 angka", "407123")
        tap("Bekukan usaha", front = true)
        see("Hasilnya belum diketahui")
        shot("bekukan-hasil-belum-diketahui")
        tap("Coba lagi", front = true)
        see("Usahanya dibekukan")
        shot("bekukan-selesai")
    }

    @Test fun refusedAction() {
        server.refuse("POST /apps/catatkerja/actions", 422, "invalid_request")
        open(Destination.Person(OpsAppSlug.catatkerja, "u1"))
        tap("Keluarkan dari semua perangkat")
        type("Kode 6 angka", "407123")
        tap("Keluarkan dari semua perangkat", front = true)
        see("Nggak bisa dijalankan")
        shot("ditolak")
    }

    @Test fun notConnected() {
        for (app in listOf("catatkerja", "catatsaldo")) for (list in listOf("accounts", "organizations", "audience")) {
            server.refuse("GET /apps/$app/$list", 503, "app_unavailable", message = "Belum disambungkan.")
        }
        page("belum-tersambung", Destination.Users, "CatatKerja belum disambungkan")
    }

    @Test fun oneAppSilent() {
        server.refuse("GET /apps/catatsaldo/accounts", 503, "app_unavailable", message = "CatatSaldo belum bisa dihubungi.")
        open(Destination.Users)
        see("CatatSaldo belum bisa dihubungi")
        shot("satu-app-gagal")
    }

    @Test fun longNames() {
        val long = "Perkumpulan Pedagang Pasar Induk Kramat Jati dan Sekitarnya Cabang Kedua Belas"
        server.businesses = server.businesses.map { it.copy(name = "$long ${it.id}", employees = 1_234_567) }
        open(Destination.Users)
        tap("Usaha")
        see("$long o1")
        shot("nama-panjang")
        tap("$long o1")
        see("Bekukan usaha")
        shot("nama-panjang-detail")
        tap("Bekukan usaha")
        see("Kode autentikator")
        shot("nama-panjang-lembar")
    }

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
