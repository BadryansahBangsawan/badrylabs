package com.badrylabs.hq.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** How far the owner has pulled the screen down, in pixels, and the hop of the ball while it asks. */
@Stable
class Pull(private val scope: CoroutineScope, density: Density) {
    private val most = with(density) { 96.dp.toPx() }
    private val enough = with(density) { 64.dp.toPx() }
    private val hopHeight = with(density) { 18.dp.toPx() }
    private val drawn = Animatable(0f)
    private val hop = Animatable(0f)

    /** Far enough: letting go asks again. */
    val armed by derivedStateOf { drawn.value >= enough }

    /** Read while drawing only. */
    fun offset(): Float = drawn.value - hopHeight * abs(sin(hop.value * PI)).toFloat()

    internal fun drag(by: Float): Float {
        val before = drawn.value
        // The further, the heavier.
        val weight = if (by > 0) 0.55f * (1 - before / most).coerceAtLeast(0.05f) else 0.55f
        val next = (before + by * weight).coerceIn(0f, most)
        scope.launch { drawn.snapTo(next) }
        return if (next == before) 0f else by
    }

    internal val isOut get() = drawn.value > 0.5f

    internal suspend fun release() = drawn.animateTo(0f, Marker.Bounce)

    /** Jumps in place until [done] says that the answer is here. */
    internal suspend fun hopUntil(done: () -> Boolean) {
        do {
            hop.snapTo(0f)
            hop.animateTo(1f, androidx.compose.animation.core.tween(420, easing = androidx.compose.animation.core.LinearEasing))
        } while (!done())
        hop.snapTo(0f)
    }
}

/**
 * Pull to refresh. On a screen with the line its ball does the moving; [ballFromTop] is for the
 * others, where a small ball comes down from the edge.
 */
@Composable
fun Refreshable(pull: Pull, refreshing: Boolean, onRefresh: () -> Unit, ballFromTop: Boolean = false, content: @Composable () -> Unit) {
    val ask by rememberUpdatedState(onRefresh)
    val busy by rememberUpdatedState(refreshing)
    var asked by remember { mutableStateOf(false) }
    val connection = remember(pull) {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset =
                if (available.y < 0 && pull.isOut && source == NestedScrollSource.UserInput) Offset(0f, pull.drag(available.y)) else Offset.Zero

            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset =
                if (available.y > 0 && source == NestedScrollSource.UserInput) Offset(0f, pull.drag(available.y)) else Offset.Zero

            override suspend fun onPreFling(available: Velocity): Velocity {
                if (!pull.isOut) return Velocity.Zero
                if (pull.armed) {
                    asked = true
                    ask()
                }
                pull.release()
                return available
            }
        }
    }
    LaunchedEffect(asked) {
        if (!asked) return@LaunchedEffect
        pull.hopUntil { !busy }
        asked = false
    }
    val c = Hq.colors
    val again = stringResource(R.string.retry)
    val radius = with(LocalDensity.current) { 11.dp.toPx() }
    Box(
        Modifier
            .nestedScroll(connection)
            .semantics { customActions = listOf(CustomAccessibilityAction(again) { ask(); true }) }
            .drawWithContent {
                drawContent()
                val out = pull.offset()
                if (ballFromTop && (out > 0.5f || asked)) {
                    val y = if (asked && out <= 0) radius * 5 + out else out
                    drawCircle(c.today, radius, Offset(size.width / 2, y - radius + 12.dp.toPx()))
                }
            },
    ) { content() }
}

@Composable
fun rememberPull(): Pull {
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val density = LocalDensity.current
    return remember(density) { Pull(scope, density) }
}
