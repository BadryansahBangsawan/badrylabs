package com.badrylabs.hq.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitHorizontalTouchSlopOrCancellation
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.DayValue
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.drop

/** The two sizes of the drawing. */
private class Sizes(val field: Dp, val top: Dp, val right: Dp, val ball: Dp, val stroke: Dp, val lift: Dp, val place: Dp, val icon: Dp, val logo: Dp)

private val Small = Sizes(228.dp, 76.dp, 40.dp, 34.dp, 3.dp, 31.dp, 38.dp, 15.dp, 30.dp)
private val Large = Sizes(312.dp, 56.dp, 64.dp, 44.dp, 3.5.dp, 36.dp, 47.dp, 19.dp, 40.dp)

/** A phone has room for what changes the line: outages and releases. A tap on a day names the rest. */
private val PhoneKinds = setOf(LineEvent.Kind.Down, LineEvent.Kind.Release, LineEvent.Kind.App, LineEvent.Kind.Instagram)
private val WideKinds = PhoneKinds + LineEvent.Kind.Review + LineEvent.Kind.BuildFailed

/** How long an older day stays on screen after the finger has left. */
private const val READ_MS = 3_000L

/**
 * One line from edge to edge that ends in today, the ember ball. A tap or a drag sends the ball to
 * another day; a little later it rolls back. Pulling the screen pulls the ball off its line.
 */
@Composable
fun Timeline(
    line: List<DayValue>,
    events: List<LineEvent>,
    label: String,
    /** Old data: the line steps back. */
    quiet: Boolean,
    pull: Pull,
    color: Color = Hq.colors.ink,
) {
    if (line.isEmpty()) return
    val c = Hq.colors
    val say = LocalSay.current
    val sizes = if (Hq.wide) Large else Small
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val today = line.size - 1
    val points = remember(line) { pointsOf(line) }
    val nobody = remember(line) { line.all { it.value == 0L } }

    var read by remember(today) { mutableIntStateOf(today) }
    var held by remember { mutableStateOf(false) }
    var byTouch by remember { mutableStateOf(false) }
    val ball = remember(today) { Animatable(1f) }

    fun go(day: Int, touch: Boolean) {
        val next = day.coerceIn(0, today)
        byTouch = touch
        if (next == read) return
        read = next
        if (touch) haptic.performHapticFeedback(HapticFeedbackType.SegmentTick)
    }
    LaunchedEffect(read, today) {
        val x = points[read].x
        if (held) ball.animateTo(x, tween(90)) else ball.animateTo(x, Marker.Bounce)
    }
    LaunchedEffect(read, held, byTouch) {
        // A keyboard or TalkBack stays where it is until it goes on.
        if (read == today || held || !byTouch) return@LaunchedEffect
        delay(READ_MS)
        read = today
    }

    val value = line[read]
    val reading = read != today
    val happened = events.filter { it.date == value.date }.map { it.label }
    val said = stringResource(R.string.read_day, if (reading) say.day(value.date) else stringResource(R.string.today), say.people(value.value))
    val next = stringResource(R.string.next_day)
    val previous = stringResource(R.string.previous_day)

    var focused by remember { mutableStateOf(false) }
    val goTo by rememberUpdatedState<(Int, Boolean) -> Unit>(::go)
    Column {
        Box(
            Modifier
                .fillMaxWidth()
                .height(sizes.field)
                .clearAndSetSemantics {
                    contentDescription = label
                    stateDescription = (listOf(said) + happened).joinToString()
                    progressBarRangeInfo = ProgressBarRangeInfo(read.toFloat(), 0f..today.toFloat().coerceAtLeast(1f), (today - 1).coerceAtLeast(0))
                    setProgress { to ->
                        go(to.roundToInt(), touch = false)
                        true
                    }
                    customActions = listOf(
                        CustomAccessibilityAction(previous) { go(read - 1, touch = false); true },
                        CustomAccessibilityAction(next) { go(read + 1, touch = false); true },
                    )
                }
                .onKeyEvent {
                    if (it.type != KeyEventType.KeyDown) return@onKeyEvent false
                    val to = when (it.key) {
                        Key.DirectionLeft -> read - 1
                        Key.DirectionRight -> read + 1
                        Key.PageDown -> read - 7
                        Key.PageUp -> read + 7
                        Key.MoveHome -> 0
                        Key.MoveEnd -> today
                        else -> return@onKeyEvent false
                    }
                    go(to, touch = false)
                    true
                }
                .onFocusChanged { focused = it.isFocused }
                .focusable()
                .pointerInput(today, sizes) {
                    val width = size.width - sizes.right.toPx()
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        val start = down.position.x
                        // Up and down belongs to the list; only sideways reads days.
                        val drag = awaitHorizontalTouchSlopOrCancellation(down.id) { change, _ -> change.consume() }
                        if (drag == null) {
                            val up = currentEvent.changes.firstOrNull { it.id == down.id }
                            if (up != null && !up.pressed && !up.isConsumed && abs(up.position.y - down.position.y) < viewConfiguration.touchSlop) {
                                goTo(nearestDay(start / width, today + 1), true)
                            }
                            return@awaitEachGesture
                        }
                        held = true
                        goTo(nearestDay(drag.position.x / width, today + 1), true)
                        try {
                            horizontalDrag(drag.id) {
                                it.consume()
                                goTo(nearestDay(it.position.x / width, today + 1), true)
                            }
                        } finally {
                            held = false
                        }
                    }
                }
                .drawWithCache {
                    val top = sizes.top.toPx()
                    val right = size.width - sizes.right.toPx()
                    // Without a single person the line would lie under the edge: five dp keep it whole.
                    val bottom = size.height - (if (nobody) 5.dp.toPx() else 0f)
                    fun at(point: Point) = Offset(point.x * right, top + point.y * (bottom - top))
                    val spots = points.map(::at)
                    val curve = Path()
                    curve.moveTo(0f, spots.first().y)
                    spots.zipWithNext { a, b ->
                        val middle = (a.x + b.x) / 2
                        curve.cubicTo(middle, a.y, middle, b.y, b.x, b.y)
                    }
                    if (spots.size == 1) curve.lineTo(right, spots.first().y)
                    val area = Path().apply {
                        addPath(curve)
                        lineTo(right, size.height)
                        lineTo(0f, size.height)
                        close()
                    }
                    val stroke = Stroke(sizes.stroke.toPx())
                    val pen = if (quiet) c.inkSecond.copy(alpha = 0.75f) else color
                    val radius = sizes.ball.toPx() / 2
                    onDrawBehind {
                        if (!nobody) drawPath(area, c.chartArea)
                        drawPath(curve, pen, style = stroke)
                        val x = ball.value.coerceIn(0f, 1.02f)
                        val rest = Offset(x * right, top + heightAt(points, x) * (bottom - top))
                        val fall = pull.offset()
                        val here = rest + Offset(0f, fall)
                        // The line holds on to the ball while it is pulled.
                        if (fall > 0) drawLine(pen, rest, here, sizes.stroke.toPx())
                        drawCircle(c.page, radius + 3.dp.toPx(), here)
                        drawCircle(c.today, radius, here)
                        if (focused) drawCircle(c.ink, radius + 6.dp.toPx(), here, style = Stroke(2.dp.toPx()))
                    }
                },
        ) { Pins(events, line, points, sizes, nobody) }

        DayLabels(line, sizes, reading, points[read].x, (listOf(said) + if (reading) happened else emptyList()).joinToString(" · "))
    }
    LaunchedEffect(pull) { snapshotFlow { pull.armed }.drop(1).collect { if (it) haptic.performHapticFeedback(HapticFeedbackType.GestureThresholdActivate) } }
}

@Composable
private fun BoxScope.Pins(events: List<LineEvent>, line: List<DayValue>, points: List<Point>, sizes: Sizes, nobody: Boolean) {
    val room = (LocalWindowInfo.current.containerDpSize.width - sizes.right).value
    val wide = sizes === Large
    val pins = remember(events, line, room, wide) {
        placePins(events, line, if (wide) WideKinds else PhoneKinds, gapOf(if (wide) 40f else 34f, room, line.size))
    }
    val named = pins.find { it.event.kind == LineEvent.Kind.Release }?.takeIf { pin ->
        val x = points[pin.anchor].x
        wide && pin.shift == 0 && x < 0.85f && pins.none { points[it.anchor].x - x > 0 && points[it.anchor].x - x < 0.15f }
    }
    val bottom = sizes.field - (if (nobody) 5.dp else 0.dp)
    for (pin in pins) {
        val point = points[pin.anchor]
        // Beside the ball a pin sits lower: the ball is on the line, not above it.
        val lift = if (pin.anchor == points.size - 1) 19.dp else sizes.lift
        val x = maxOf(22.dp, (room * point.x).dp - sizes.place * pin.shift) - sizes.ball / 2
        val y = sizes.top + (bottom - sizes.top) * point.y - lift - sizes.ball / 2
        Box(Modifier.offset(x, y)) {
            PinFace(pin.event, sizes)
            if (pin === named) {
                Text(pin.event.label, Modifier.align(Alignment.CenterStart).offset(x = sizes.ball + 8.dp), style = Type.smallStrong, maxLines = 1, softWrap = false)
            }
        }
    }
}

@Composable
private fun PinFace(event: LineEvent, sizes: Sizes) {
    val c = Hq.colors
    if (event.kind == LineEvent.Kind.App) {
        if (event.app != null) {
            Box(Modifier.size(sizes.ball), Alignment.Center) { AppLogo(event.app, sizes.logo, if (sizes === Large) 11.dp else 8.dp) }
        }
        return
    }
    val (icon, back, front) = when (event.kind) {
        LineEvent.Kind.Down -> Face(Icons.ZapOff, c.dangerFill, Color.White)
        LineEvent.Kind.BuildFailed -> Face(Icons.Hammer, c.dangerFill, Color.White)
        LineEvent.Kind.Review -> Face(Icons.Star, c.review, c.brandInk)
        LineEvent.Kind.Instagram -> Face(Icons.Instagram, c.ink, c.page)
        else -> Face(Icons.Rocket, c.ink, c.page)
    }
    Box(
        Modifier.size(sizes.ball).background(back, CircleShape).border(3.dp, c.page, CircleShape),
        Alignment.Center,
    ) { Icon(icon, null, Modifier.size(sizes.icon), front) }
}

private data class Face(val icon: ImageVector, val back: Color, val front: Color)

/** The dates under the line, and the day that is being read right under the ball. */
@Composable
private fun DayLabels(line: List<DayValue>, sizes: Sizes, reading: Boolean, x: Float, text: String) {
    val say = LocalSay.current
    val wide = sizes === Large
    val ticks = remember(line, wide) { if (wide) ticksOf(line) else if (line.size > 1) listOf(0) else emptyList() }
    val c = Hq.colors
    Layout(
        {
            Text(text, style = Type.secondStrong, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (!reading) for (tick in ticks) Text(say.day(line[tick].date), color = c.inkSecond, style = Type.second, maxLines = 1)
        },
        Modifier.fillMaxWidth().padding(top = if (wide) 12.dp else 8.dp).heightIn(min = 20.dp).clearAndSetSemantics {},
    ) { measurables, constraints ->
        val edge = 20.dp.roundToPx()
        val end = if (wide) 42.dp.roundToPx() else edge
        val width = constraints.maxWidth
        val loose = constraints.copy(minWidth = 0, minHeight = 0, maxWidth = constraints.constrainWidth(width - edge - end))
        val now = measurables.first().measure(loose)
        val dates = measurables.drop(1).map { it.measure(loose) }
        val at = if (reading) x else 1f
        val left = edge + ((width - edge - end - now.width) * at).roundToInt()
        layout(width, maxOf(now.height, constraints.minHeight)) {
            now.place(left, 0)
            dates.forEachIndexed { i, date ->
                val middle = (line.indices.last.coerceAtLeast(1)).let { ticks[i].toFloat() / it } * (width - sizes.right.roundToPx())
                val start = if (wide) (middle - date.width / 2).roundToInt() else edge
                // At a large text size today needs the room.
                if (start + date.width + edge / 2 < left) date.place(start, 0)
            }
        }
    }
}
