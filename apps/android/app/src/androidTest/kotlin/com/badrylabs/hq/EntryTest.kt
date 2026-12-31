package com.badrylabs.hq

import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.lifecycle.Lifecycle
import com.badrylabs.hq.lock.Biometrics
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EntryTest : HqTest() {
    private fun password() {
        type("Email", "rina@contoh.id")
        type("Kata sandi", "kata sandi panjang")
        tap("Masuk")
    }

    @Test
    fun missingFieldsAreNamedAndNothingIsSent() {
        open(signedIn = false)
        tap("Masuk")
        see("Emailnya belum diisi").shown()
        see("Kata sandinya belum diisi").shown()
        type("Email", "rina")
        see("Emailnya belum lengkap").shown()
        // It may read which version is the newest; nothing that was typed goes out.
        assertEquals(emptyList<String>(), synchronized(server.requests) { server.requests.filterNot { it.startsWith("GET ") } })
    }

    @Test
    fun passwordAndCodeOpenTheDashboard() {
        open(signedIn = false)
        see("badry.labs")
        password()
        see("Kode autentikator")
        type("Kode 6 angka", "407")
        tap("Lanjut")
        see("Kodenya harus 6 angka").shown()
        type("Kode 6 angka", "407 123")
        compose.onNode(hasSetTextAction() and hasContentDescription("Kode 6 angka")).performImeAction()
        see("orang minggu ini").shown()
        assertTrue(server.requests.any { it == """POST /two-factor/verify-totp {"code":"407123"}""" })
    }

    @Test
    fun aRecoveryCodeOpensItToo() {
        open(signedIn = false)
        password()
        tap("Pakai kode pemulihan")
        see("Kode pemulihan")
        type("Salah satu kode yang kamu simpan", "aaaaa-11111")
        tap("Lanjut")
        see("orang minggu ini")
        asked("""POST /two-factor/verify-backup-code {"code":"aaaaa-11111"}""")
    }

    @Test
    fun everyRefusalSaysWhatToDo() {
        open(signedIn = false)
        server.refuse("POST /sign-in/email", 401, "unauthorized", "password")
        password()
        see("Email atau kata sandinya salah").shown()

        server.refuse("POST /sign-in/email", 500)
        type("Kata sandi", "yang lain lagi")
        tap("Masuk")
        see("Server nggak menjawab. Coba lagi.").shown()

        server.refuse("POST /sign-in/email", 429, "rate_limited")
        tap("Masuk")
        see("Kebanyakan nyoba. Tunggu sebentar, lalu coba lagi.").shown()

        server.refusals.clear()
        tap("Masuk")
        see("Kode autentikator")
        server.refuse("POST /two-factor/verify-totp", 401, "unauthorized", "code")
        type("Kode 6 angka", "111111")
        tap("Lanjut")
        see("Kodenya salah atau sudah lewat").shown()

        server.refuse("POST /two-factor/verify-totp", 401, "unauthorized")
        type("Kode 6 angka", "222222")
        tap("Lanjut")
        see("Kelamaan. Masuk lagi, ya.").shown()
    }

    @Test
    fun aSessionThatEndsLeadsBackToTheSignInWithTheReason() {
        server.refuse("GET /overview", 401, "unauthorized")
        open()
        see("Sesi kamu habis. Masuk lagi, ya.").shown()
    }

    @Test
    fun theLockShowsNothingUntilTheFinger() {
        app.finger.enrolled = true
        app.lock.set(true)
        app.lock.leave()
        open()
        see("Halo, Badry").shown()
        seeNot("orang minggu ini")
        app.finger.answer(Biometrics.Outcome.Failed)
        see("Belum terbuka. Coba lagi, atau pakai kode autentikator.").shown()
        tap("Buka pakai sidik jari")
        compose.waitForIdle()
        app.finger.answer(Biometrics.Outcome.Opened)
        see("orang minggu ini").shown()
    }

    @Test
    fun theLockAsksAnewAfterTheOwnerLeft() {
        app.finger.enrolled = true
        app.lock.set(true)
        app.lock.leave()
        open()
        see("Halo, Badry")
        // The phone takes its question away with the app.
        app.finger.answer(Biometrics.Outcome.Cancelled)
        scenario.moveToState(Lifecycle.State.CREATED)
        scenario.moveToState(Lifecycle.State.RESUMED)
        see("Halo, Badry")
        compose.waitForIdle()
        app.finger.answer(Biometrics.Outcome.Opened)
        see("orang minggu ini").shown()
    }

    @Test
    fun theLockOpensWithTheCodeWhenTheFingerIsGone() {
        app.lock.set(true)
        app.lock.leave()
        open()
        see("Sidik jari di HP ini sudah nggak ada. Pakai kode autentikator.").shown()
        tap("Pakai kode autentikator")
        see("badry.labs")
        back()
        see("Halo, Badry")
        tap("Pakai kode autentikator")
        password()
        see("Kode autentikator")
        type("Kode 6 angka", "407123")
        tap("Lanjut")
        see("orang minggu ini").shown()
        // The session behind the lock is not left on the server.
        assertTrue(server.requests.any { it.startsWith("POST /sign-out") })
    }

    @Test
    fun signingInSwitchesTheLockOnWhereThePhoneCan() {
        app.getSharedPreferences("choices", 0).edit().clear().commit()
        app.finger.enrolled = true
        open(signedIn = false)
        password()
        see("Kode autentikator")
        type("Kode 6 angka", "407123")
        tap("Lanjut")
        see("orang minggu ini")
        assertTrue(app.lock.enabled.value)
    }

    @Test
    fun signingOutGoesBackToTheSignIn() {
        open(com.badrylabs.hq.nav.Destination.Settings)
        tap("Keluar")
        see("badry.labs")
        seeNot("Sesi kamu habis. Masuk lagi, ya.")
        assertTrue(server.requests.any { it.startsWith("POST /sign-out") })
    }
}
