package com.badrylabs.hq.widget

import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.DayValue
import com.badrylabs.hq.api.Overview
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.api.OverviewEvent
import com.badrylabs.hq.data.Stored
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.millis
import org.junit.Assert.assertEquals
import org.junit.Test

class FacesTest {
    private val made = "2026-12-29T13:45:00Z"

    private fun app(slug: AppSlug, status: OverviewApp.Status, checkedAt: String? = made) =
        OverviewApp(slug, slug.name, status, null, null, emptyList(), null, null, null, null, null, checkedAt, null)

    private fun overview(vararg apps: OverviewApp, events: List<OverviewEvent> = emptyList(), active: Long? = 42) =
        Overview(made, 30, null, Overview.Headline(active, 5, 60), listOf(DayValue("2026-12-29", 4)), events, apps.toList(), null, 0, emptyList())

    private val up = app(AppSlug.catatkerja, OverviewApp.Status.up)
    private val unreleased = app(AppSlug.awet, OverviewApp.Status.unreleased, null)

    @Test
    fun `without a session nothing stored is used`() {
        assertEquals(Face.SignedOut, faceOf(false, Stored(1L, 0), 0) { it })
        assertEquals(Face.Waiting, faceOf(true, null as Stored<Long>?, 0) { it })
    }

    @Test
    fun `data is old once two refreshes were missed`() {
        val hour = 60 * 60 * 1000L
        assertEquals(Face.Of(1L, 0, old = false), faceOf(true, Stored(1L, 0), hour) { it })
        assertEquals(Face.Of(1L, 0, old = true), faceOf(true, Stored(1L, 0), hour + 1) { it })
    }

    @Test
    fun `an app that is not released does not keep the others from running`() {
        assertEquals(Status.Running(millis(made)), statusOf(overview(up, unreleased)))
    }

    @Test
    fun `an outage names the app since its last event, and more than one leads to the alerts`() {
        val events = listOf("2026-12-20T01:00:00Z", "2026-12-29T13:41:00Z").mapIndexed { i, at ->
            OverviewEvent("e$i", AppSlug.catatsaldo, OverviewEvent.Kind.down, at, at.take(10), "")
        }
        val down = app(AppSlug.catatsaldo, OverviewApp.Status.down)
        val one = statusOf(overview(up, down, events = events))
        assertEquals(Status.Down(AppSlug.catatsaldo, "catatsaldo", millis("2026-12-29T13:41:00Z")), one)
        assertEquals(Destination.ServerDown(AppSlug.catatsaldo, null), one.destination)
        val two = statusOf(overview(up.copy(status = OverviewApp.Status.down), down, events = events))
        assertEquals(Status.SeveralDown(2, millis("2026-12-29T13:41:00Z")), two)
        assertEquals(Destination.Alerts, two.destination)
    }

    @Test
    fun `what nobody has checked is not called running`() {
        assertEquals(Status.Unchecked(listOf("catatsaldo")), statusOf(overview(up, app(AppSlug.catatsaldo, OverviewApp.Status.unknown, null))))
        assertEquals(Status.Unchecked(emptyList()), statusOf(overview(unreleased)))
    }

    @Test
    fun `before the first measurement the line lies flat`() {
        val week = weekOf(overview(up, active = null).copy(line = emptyList()))
        assertEquals(null, week.active)
        assertEquals(30, week.line.size)
    }
}
