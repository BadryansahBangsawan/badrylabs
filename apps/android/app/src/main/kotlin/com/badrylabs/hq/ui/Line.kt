package com.badrylabs.hq.ui

import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.DayValue
import com.badrylabs.hq.api.Overview
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.api.OverviewEvent
import java.time.LocalDate
import kotlin.math.ceil
import kotlin.math.roundToInt

/** Position of a day on the line: both 0 to 1, [y] counted from the top. */
data class Point(val x: Float, val y: Float)

fun pointsOf(line: List<DayValue>): List<Point> {
    val most = line.maxOfOrNull { it.value }?.coerceAtLeast(1) ?: 1
    val last = (line.size - 1).coerceAtLeast(1)
    return line.mapIndexed { i, day -> Point(if (line.size == 1) 1f else i.toFloat() / last, 1 - day.value.toFloat() / most) }
}

/**
 * The height of the drawn line at [x]. The line is level at every day, so no peak is higher than its
 * value; the ball rolls along the same curve.
 */
fun heightAt(points: List<Point>, x: Float): Float {
    if (points.size < 2) return points.firstOrNull()?.y ?: 1f
    val at = x.coerceIn(0f, 1f) * (points.size - 1)
    val i = at.toInt().coerceAtMost(points.size - 2)
    // The curve goes half-way sideways before it turns: x(t) = 1.5t - 1.5t² + t³, solved for t.
    val share = at - i
    var t = share
    repeat(6) {
        val off = t * (1.5f - 1.5f * t + t * t) - share
        t -= off / (1.5f - 3 * t + 3 * t * t)
    }
    val eased = t * t * (3 - 2 * t)
    return points[i].y + (points[i + 1].y - points[i].y) * eased
}

fun nearestDay(x: Float, count: Int): Int = (x * (count - 1)).roundToInt().coerceIn(0, count - 1)

/** A mark on the line: something that happened to an app, or on the site what brought people in. */
data class LineEvent(val id: String, val at: String, val date: String, val label: String, val kind: Kind, val app: AppSlug?) {
    enum class Kind { Release, Down, Up, BuildFailed, Review, App, Instagram }
}

fun OverviewEvent.onLine() = LineEvent(
    id, at, date, label,
    when (kind) {
        OverviewEvent.Kind.release -> LineEvent.Kind.Release
        OverviewEvent.Kind.down -> LineEvent.Kind.Down
        OverviewEvent.Kind.up -> LineEvent.Kind.Up
        OverviewEvent.Kind.build_failed -> LineEvent.Kind.BuildFailed
        OverviewEvent.Kind.review -> LineEvent.Kind.Review
    },
    app,
)

/**
 * [day] is the day of the event, [anchor] the day it hangs from and [shift] the places to the left
 * of it; they differ when neighbours share a place.
 */
data class Pin(val event: LineEvent, val day: Int, val anchor: Int, val shift: Int)

/**
 * Places the events above the line, newest first. Events closer together than [minGap] days would
 * cover each other, so they line up to the left of the newest one. Today belongs to the ball.
 */
fun placePins(events: List<LineEvent>, line: List<DayValue>, kinds: Set<LineEvent.Kind>, minGap: Int): List<Pin> {
    val index = line.withIndex().associate { (i, day) -> day.date to i }
    var anchor = line.size - 1
    var shift = 0
    return events
        .mapNotNull { event -> index[event.date]?.takeIf { event.kind in kinds }?.let { event to it } }
        .sortedWith(compareByDescending<Pair<LineEvent, Int>> { it.second }.thenByDescending { it.first.at })
        .map { (event, day) ->
            if (anchor - day < minGap * (shift + 1)) {
                shift += 1
            } else {
                anchor = day
                shift = 0
            }
            Pin(event, day, anchor, shift)
        }
}

/** How many days apart two pins must be when each takes [pin] of a line that is [width] wide. */
fun gapOf(pin: Float, width: Float, days: Int): Int = ceil(pin * (days - 1).coerceAtLeast(1) / width).toInt()

/** Round days under the line, none under the label of today or cut off at the left edge. */
fun ticksOf(line: List<DayValue>): List<Int> {
    val last = line.size - 1
    val step = if (line.size > 60) 15 else if (line.size > 10) 5 else 1
    return line.indices.filter { i ->
        val day = LocalDate.parse(line[i].date).dayOfMonth
        val at = i.toFloat() / last
        day % step == 0 && day <= 30 && at > 0.03f && at < 0.85f
    }
}

/** Days with a server outage, for the red bars. */
fun outageDays(events: List<OverviewEvent>, app: AppSlug): Set<String> =
    events.filter { it.kind == OverviewEvent.Kind.down && it.app == app }.mapTo(HashSet()) { it.date }

/** When the running outage of an app began; the last check when its event has not arrived yet. */
fun downSince(overview: Overview, app: OverviewApp): String =
    overview.events.filter { it.kind == OverviewEvent.Kind.down && it.app == app.slug }.maxOfOrNull { it.at }
        ?: app.checkedAt
        ?: overview.generatedAt

/** The days to draw. Before the first measurement all apps together lie flat at zero. */
fun lineOf(line: List<DayValue>, days: Int, at: Long): List<DayValue> {
    if (line.isNotEmpty()) return line
    val today = dayOf(at)
    return List(days) { DayValue(today.minusDays((days - 1 - it).toLong()).toString(), 0) }
}
