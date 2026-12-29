package com.badrylabs.hq.ui

import com.badrylabs.hq.api.DayValue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LineTest {
    private fun line(vararg values: Long) = values.mapIndexed { i, value -> DayValue("2026-12-%02d".format(i + 1), value) }
    private fun event(id: String, day: Int, kind: LineEvent.Kind = LineEvent.Kind.Release) =
        LineEvent(id, "2026-12-%02dT08:00:00Z".format(day), "2026-12-%02d".format(day), id, kind, null)

    @Test
    fun `days spread over the width and the best day touches the top`() {
        assertEquals(listOf(Point(0f, 0.5f), Point(0.5f, 0f), Point(1f, 1f)), pointsOf(line(5, 10, 0)))
    }

    @Test
    fun `a single day is today, at the ball`() = assertEquals(listOf(Point(1f, 0f)), pointsOf(line(3)))

    @Test
    fun `days without anybody lie on the ground`() = assertTrue(pointsOf(line(0, 0)).all { it.y == 1f })

    @Test
    fun `the ball rolls through every day and never above one`() {
        val points = pointsOf(line(5, 10, 0))
        for (point in points) assertEquals(point.y, heightAt(points, point.x), 0.001f)
        assertEquals(0.25f, heightAt(points, 0.25f), 0.001f)
        for (step in 0..100) assertTrue(heightAt(points, step / 100f) in -0.001f..1.001f)
    }

    @Test
    fun `a finger beside the line still reads a day`() {
        assertEquals(0, nearestDay(-0.4f, 30))
        assertEquals(29, nearestDay(1.3f, 30))
        assertEquals(15, nearestDay(0.51f, 30))
    }

    @Test
    fun `pins that would cover each other stand side by side`() {
        val pins = placePins(
            listOf(event("old", 2), event("near", 9), event("new", 10), event("hidden", 5, LineEvent.Kind.Up), event("other month", 40)),
            line(*LongArray(20) { 1 }),
            setOf(LineEvent.Kind.Release),
            minGap = 3,
        )
        assertEquals(listOf("new", "near", "old"), pins.map { it.event.id })
        assertEquals(listOf(9 to 0, 9 to 1, 1 to 0), pins.map { it.anchor to it.shift })
    }

    @Test
    fun `before the first measurement the days are there, at zero`() {
        val days = lineOf(emptyList(), 7, millis("2026-12-29T18:00:00Z"))
        // 01.00 in Jakarta is the next day already.
        assertEquals("2026-12-24" to "2026-12-30", days.first().date to days.last().date)
        assertTrue(days.all { it.value == 0L })
    }
}
