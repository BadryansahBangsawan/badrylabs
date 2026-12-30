package com.badrylabs.hq

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.performClick
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.nav.Destination
import org.junit.Assert.assertEquals
import org.junit.Test

/** The ways through the app: dock, back, links, turning the phone, and what a screen reader needs. */
class WayTest : HqTest() {
    private fun chosen(name: String) = compose.waitUntil("$name chosen", 10_000) {
        compose.onAllNodes(hasContentDescription(name) and SemanticsMatcher.expectValue(SemanticsProperties.Selected, true)).fetchSemanticsNodes().isNotEmpty()
    }

    @Test
    fun theDockOpensEveryPlaceAndBackGoesHome() {
        open()
        named("Pengguna").performClick()
        see("Rina Lestari").shown()
        named("Pengumuman").performClick()
        see("orang akan menerima").shown()
        named("Riwayat").performClick()
        see("perubahan bulan ini").shown()
        named("Situs").performClick()
        see("mampir minggu ini").shown()
        back()
        see("orang minggu ini")
        chosen("Aktivitas")
    }

    @Test
    fun anAppStaysChosenOnTheNextPlaceAndBackLetsItGo() {
        open()
        named("CatatKerja").performClick()
        see("dari 60 orang")
        named("Riwayat").performClick()
        see("perubahan bulan ini")
        chosen("CatatKerja")
        back()
        see("dari 60 orang")
        back()
        see("orang minggu ini")
    }

    @Test
    fun aLinkToAStoryHasAWayBack() {
        open(Destination.Story("s2"))
        see("Mau booking online sama pengingat WA.")
        back()
        see("mampir minggu ini")
        back()
        see("orang minggu ini")
    }

    @Test
    fun aLinkToAnOutageLeadsBackOverTheAlerts() {
        server.overview = Sample.down(server.overview)
        open(Destination.ServerDown(AppSlug.catatkerja, "a1"))
        see("menit mati")
        back()
        see("perlu dilihat")
        back()
        named("Menu utama")
    }

    @Test
    fun turningThePhoneKeepsThePlaceAndTheWords() {
        open(Destination.EditApp(AppSlug.catatsaldo))
        see("Belum ada perubahan")
        type("Judul, bahasa Indonesia", "Uangmu rapi")
        scenario.recreate()
        see("Uangmu rapi")
        back()
        tap("Buang perubahan")
        see("mampir minggu ini")
        chosen("Situs")
    }

    /** Everything that can be tapped has a name and is large enough, on every screen. */
    @Test
    fun everythingToTapHasANameAndRoom() {
        val faults = mutableListOf<String>()
        for (to in listOf(null, Destination.App(AppSlug.catatkerja), Destination.Alerts, Destination.History, Destination.Stories, Destination.Settings, Destination.Story("s1"), Destination.EditApp(AppSlug.catatsaldo), Destination.Users, Destination.Person(OpsAppSlug.catatkerja, "u1"), Destination.Business("o1"), Destination.BusinessPeople("o1"), Destination.Announcements, Destination.Announce("o1"))) {
            open(to)
            compose.waitUntil("$to loaded", 10_000) { compose.onAllNodes(hasContentDescription("Memuat")).fetchSemanticsNodes().isEmpty() && compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick)).fetchSemanticsNodes().size > 1 }
            val density = app.resources.displayMetrics.density
            for (node in compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick)).fetchSemanticsNodes()) {
                val text = node.config.getOrNull(SemanticsProperties.Text)?.joinToString { it.text }.orEmpty()
                val name = node.config.getOrNull(SemanticsProperties.ContentDescription)?.joinToString().orEmpty()
                val edit = node.config.getOrNull(SemanticsProperties.EditableText)
                if (text.isBlank() && name.isBlank() && edit == null) faults += "$to: no name at ${node.boundsInRoot}"
                val touch = node.touchBoundsInRoot
                val clipped = node.boundsInRoot.height < node.size.height - 1 || node.boundsInRoot.width < node.size.width - 1
                if (!clipped && (touch.height < 48 * density - 1 || touch.width < 34 * density - 1)) faults += "$to: \"$text$name\" is ${touch.width / density} x ${touch.height / density}"
            }
            close()
        }
        assertEquals(emptyList<String>(), faults)
    }
}
