package com.badrylabs.hq.ui

import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitHorizontalTouchSlopOrCancellation
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

/** How long an older day stays on screen after the finger has left. */
private const val READ_MS = 3_000L

/** The day of a chart that is being read: the [last] one until somebody looks at another. */
@Stable
class Reading(val last: Int, private val haptic: HapticFeedback) {
    var day by mutableIntStateOf(last)
        private set

    /** A finger is on the chart. */
    var held by mutableStateOf(false)

    /** Reading by touch goes back by itself; a keyboard or TalkBack stays until it goes on. */
    var byTouch by mutableStateOf(false)
        private set
    var focused by mutableStateOf(false)

    val older get() = day != last

    fun go(to: Int, touch: Boolean) {
        val next = to.coerceIn(0, last)
        byTouch = touch
        if (next == day) return
        day = next
        if (touch) haptic.performHapticFeedback(HapticFeedbackType.SegmentTick)
    }

    fun back() {
        day = last
    }
}

@Composable
fun rememberReading(last: Int): Reading {
    val haptic = LocalHapticFeedback.current
    val reading = remember(last, haptic) { Reading(last, haptic) }
    LaunchedEffect(reading, reading.day, reading.held, reading.byTouch) {
        if (!reading.older || reading.held || !reading.byTouch) return@LaunchedEffect
        delay(READ_MS)
        reading.back()
    }
    return reading
}

/**
 * Reads days by a tap or a drag, by the arrow keys and with TalkBack. The days lie from the left
 * edge to [right] before the other.
 */
@Composable
fun Modifier.reads(reading: Reading, label: String, said: String, right: Dp = 0.dp): Modifier {
    val next = stringResource(R.string.next_day)
    val previous = stringResource(R.string.previous_day)
    val day = reading.day
    val last = reading.last
    return this
        .clearAndSetSemantics {
            contentDescription = label
            stateDescription = said
            progressBarRangeInfo = ProgressBarRangeInfo(day.toFloat(), 0f..last.toFloat().coerceAtLeast(1f), (last - 1).coerceAtLeast(0))
            setProgress { to ->
                reading.go(to.roundToInt(), touch = false)
                true
            }
            customActions = listOf(
                CustomAccessibilityAction(previous) { reading.go(day - 1, touch = false); true },
                CustomAccessibilityAction(next) { reading.go(day + 1, touch = false); true },
            )
        }
        .onKeyEvent {
            if (it.type != KeyEventType.KeyDown) return@onKeyEvent false
            val to = when (it.key) {
                Key.DirectionLeft -> day - 1
                Key.DirectionRight -> day + 1
                Key.PageDown -> day - 7
                Key.PageUp -> day + 7
                Key.MoveHome -> 0
                Key.MoveEnd -> last
                else -> return@onKeyEvent false
            }
            reading.go(to, touch = false)
            true
        }
        .onFocusChanged { reading.focused = it.isFocused }
        .focusable()
        .pointerInput(reading, right) {
            val width = size.width - right.toPx()
            awaitEachGesture {
                val down = awaitFirstDown()
                val start = down.position.x
                // Up and down belongs to the list; only sideways reads days.
                val drag = awaitHorizontalTouchSlopOrCancellation(down.id) { change, _ -> change.consume() }
                if (drag == null) {
                    val up = currentEvent.changes.firstOrNull { it.id == down.id }
                    if (up != null && !up.pressed && !up.isConsumed && abs(up.position.y - down.position.y) < viewConfiguration.touchSlop) {
                        reading.go(nearestDay(start / width, last + 1), touch = true)
                    }
                    return@awaitEachGesture
                }
                reading.held = true
                reading.go(nearestDay(drag.position.x / width, last + 1), touch = true)
                try {
                    horizontalDrag(drag.id) {
                        it.consume()
                        reading.go(nearestDay(it.position.x / width, last + 1), touch = true)
                    }
                } finally {
                    reading.held = false
                }
            }
        }
}
