package com.badrylabs.hq

import android.graphics.Bitmap
import android.os.SystemClock
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.assertTextContains
import androidx.test.platform.app.InstrumentationRegistry
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.ThemeMode
import java.io.File
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/** Lists with their details beside them, on a tablet that is this phone with other measures. */
class PanesTest : HqTest() {
    private val automation = InstrumentationRegistry.getInstrumentation().uiAutomation

    /** In dp: a pixel is one here. */
    private fun size(width: Int, height: Int) {
        shell("wm density 160")
        shell("wm size ${width}x$height")
        compose.waitUntil("$width wide", 10_000) { app.resources.configuration.screenWidthDp == width }
        compose.waitForIdle()
    }

    @After
    fun asItWas() {
        shell("wm size reset")
        shell("wm density reset")
    }

    private fun left(text: String) = compose.onAllNodesWithText(text).fetchSemanticsNodes().first().boundsInWindow.left

    private fun chosenRow() = compose.onAllNodes(SemanticsMatcher.expectValue(SemanticsProperties.Selected, true))
        .fetchSemanticsNodes().flatMap { it.config.getOrNull(SemanticsProperties.Text).orEmpty() }.map { it.text }

    @Test
    fun aPersonLiesBesideTheListAndBackClosesItFirst() {
        size(1280, 800)
        open(Destination.Users)
        tap("Rina Lestari")
        see("rina@contoh.id").shown()
        see("Yohanes Rumbiak").shown()
        assertTrue(left("rina@contoh.id") > left("Yohanes Rumbiak"))
        assertTrue("Rina Lestari" in chosenRow())

        // Another row takes its place, so one step back is enough.
        tap("Yohanes Rumbiak")
        see("yohanes@contoh.id").shown()
        seeNot("rina@contoh.id")
        back()
        seeNot("yohanes@contoh.id")
        see("Yohanes Rumbiak").shown()
        back()
        see("orang pakai app kamu minggu ini")
    }

    @Test
    fun aBusinessAndItsPeopleKeepTheirOwnLists() {
        size(1000, 800)
        open(Destination.Users)
        tap("Usaha")
        tap("Bengkel Maju Terus")
        see("Bekukan usaha").shown()
        see("Toko Sinar Pagi").shown()
        back()
        seeNot("Bekukan usaha")
        tap("Toko Sinar Pagi")
        see("Bekukan usaha")
        compose.onAllNodes(hasText("Lihat", substring = true) and hasText("karyawan", substring = true)).onFirst().press()
        tap("Andi Wijaya")
        see("andi@contoh.id").shown()
        assertTrue(left("andi@contoh.id") > left("Andi Wijaya"))
        back()
        seeNot("andi@contoh.id")
        back()
        see("Bekukan usaha").shown()
        see("Bengkel Maju Terus").shown()
    }

    @Test
    fun aStoryFromALinkLiesBesideTheSite() {
        size(840, 1000)
        open(Destination.Story("s2"))
        see("Mau booking online sama pengingat WA.")
        see("mampir minggu ini").shown()
        back()
        see("orang mampir ke badry.labs minggu ini")
        compose.waitForIdle()
        assertEquals(0, compose.onAllNodes(hasText("Jawab lewat email")).fetchSemanticsNodes().size)
    }

    @Test
    fun turningKeepsTheDetailAndWhatWasTyped() {
        size(1280, 800)
        open(Destination.Business("o1"))
        tap("Bekukan usaha")
        type("Ketik nama usahanya", "Toko Sinar")
        for ((width, height) in listOf(800 to 1280, 1280 to 800, 411 to 900)) {
            size(width, height)
            compose.waitUntil("the words at $width", 10_000) { compose.onAllNodes(hasSetTextAction() and hasContentDescription("Ketik nama usahanya")).fetchSemanticsNodes().isNotEmpty() }
            compose.onAllNodes(hasSetTextAction() and hasContentDescription("Ketik nama usahanya")).onFirst().assertTextContains("Toko Sinar")
        }
    }

    @Test
    fun belowThatNothingChanges() {
        size(839, 1000)
        open(Destination.Person(OpsAppSlug.catatkerja, "u1"))
        see("rina@contoh.id")
        // The panel lies over the page, whose list keeps its whole width.
        assertTrue(compose.onAllNodes(androidx.compose.ui.test.isDialog()).fetchSemanticsNodes().isNotEmpty())
    }

    /** `-e gallery <folder>` */
    @Test
    fun pictures() {
        val folder = InstrumentationRegistry.getArguments().getString("gallery")
        assumeTrue(folder != null)
        for ((name, width, height) in listOf(Triple("1280", 1280, 800), Triple("840", 840, 1100), Triple("miring", 923, 411))) {
            size(width, height)
            for ((what, to, text) in listOf(
                Triple("pengguna", Destination.Person(OpsAppSlug.catatkerja, "u1"), "rina@contoh.id"),
                Triple("usaha", Destination.Business("o1"), "Bekukan usaha"),
                Triple("cerita", Destination.Story("s1"), "Jawab lewat WhatsApp"),
                Triple("app", Destination.App(AppSlug.catatkerja), "Perlu dilihat"),
                Triple("github", Destination.App(AppSlug.pairdraw), "Datang dari"),
            )) {
                open(to)
                see(text)
                for (mode in listOf(ThemeMode.Light, ThemeMode.Dark)) {
                    app.theme.set(mode)
                    compose.waitForIdle()
                    SystemClock.sleep(500)
                    val file = File(app.getExternalFilesDir(folder), "$what-$name-${if (mode == ThemeMode.Light) "terang" else "gelap"}.png")
                    file.outputStream().use { automation.takeScreenshot().compress(Bitmap.CompressFormat.PNG, 100, it) }
                }
                app.theme.set(ThemeMode.Light)
                close()
            }
        }
    }
}
