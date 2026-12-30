package com.badrylabs.hq.ui

import androidx.compose.foundation.Indication
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.interaction.FocusInteraction
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DrawModifierNode
import androidx.compose.ui.node.invalidateDraw
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import kotlinx.coroutines.launch

/** The dashboard tokens of `docs/design-system.md`, and three colours that only `design/dasbor.fig` has. */
@Immutable
class Colors(
    val page: Color,
    val ink: Color,
    val inkSecond: Color,
    val soft: Color,
    val selected: Color,
    val line: Color,
    val chartArea: Color,
    val popover: Color,
    val ok: Color,
    val danger: Color,
    val dangerSoft: Color,
    val catatkerja: Color,
    val catatsaldo: Color,
    val dock: Color,
    val dockMarker: Color,
    val neutral: Color,
) {
    val dangerFill = Color(0xFFC0261B)
    val today = Color(0xFFFF5A1F)
    val review = Color(0xFFFFD54A)
    val fresh = Color(0xFFC23A08)

    /** The ink of the brand, on colours that are the same in both themes. */
    val brandInk = Color(0xFF0C0D0E)

    fun of(app: AppSlug?) = when (app) {
        AppSlug.catatkerja -> catatkerja
        AppSlug.catatsaldo -> catatsaldo
        else -> ink
    }
}

internal val Light = Colors(
    page = Color.White,
    ink = Color(0xFF0C0D0E),
    inkSecond = Color(0xFF5C6066),
    soft = Color(0xFFF1F2F3),
    selected = Color.White,
    line = Color(0xFFE6E8EA),
    chartArea = Color(0xFFF4F5F6),
    popover = Color.White,
    ok = Color(0xFF12733A),
    danger = Color(0xFFC0261B),
    dangerSoft = Color(0xFFFCEBEA),
    catatkerja = Color(0xFF2563EB),
    catatsaldo = Color(0xFFB98635),
    dock = Color(0xFF0C0D0E),
    dockMarker = Color.White,
    neutral = Color(0xFFD5D8DC),
)

internal val Dark = Colors(
    page = Color(0xFF0C0D0E),
    ink = Color(0xFFF5F6F7),
    inkSecond = Color(0xFFA3A8AF),
    soft = Color(0xFF1D1F22),
    selected = Color(0xFF3A3E44),
    line = Color(0xFF2A2D31),
    chartArea = Color(0xFF17191B),
    popover = Color(0xFF17191B),
    ok = Color(0xFF5CC98A),
    danger = Color(0xFFFF8A7E),
    dangerSoft = Color(0xFF3A1A17),
    catatkerja = Color(0xFF4C82F7),
    catatsaldo = Color(0xFFEFC27E),
    dock = Color(0xFF26292D),
    dockMarker = Color(0xFFF5F6F7),
    neutral = Color(0xFF3A3E44),
)

val Geist = FontFamily(
    Font(R.font.geist_medium, FontWeight.Medium),
    Font(R.font.geist_semibold, FontWeight.SemiBold),
)

private fun type(size: Int, line: Int, weight: FontWeight = FontWeight.Medium, spacing: TextUnit = 0.em) = TextStyle(
    fontFamily = Geist,
    fontWeight = weight,
    fontSize = size.sp,
    lineHeight = line.sp,
    letterSpacing = spacing,
    lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
)

private val Bold = FontWeight.SemiBold

object Type {
    val heading = type(34, 44, Bold, (-1).sp)
    val title = type(44, 52, Bold, (-0.03).em)
    val name = type(26, 33, Bold, (-0.02).em)
    val sheet = type(24, 32, Bold, (-0.02).em)
    val big = type(20, 26, Bold, (-0.01).em)
    val section = type(18, 24, Bold, (-0.3).sp)
    val hero = type(17, 22, Bold, (-0.3).sp)
    val base = type(16, 21, Bold)
    val read = type(16, 24)
    val body = type(15, 19)
    val strong = type(15, 19, Bold)
    val small = type(14, 18)
    val smallStrong = type(14, 18, Bold)
    val second = type(13, 17)
    val secondStrong = type(13, 17, Bold)
    val tiny = type(12, 16)
    val figure = type(24, 30, Bold, (-0.03).em)
}

private val LocalColors = staticCompositionLocalOf { Light }

/** The width of the pane a screen stands in, where a detail shares the window with it. */
val LocalPane = compositionLocalOf<Dp?> { null }

object Hq {
    val colors: Colors @Composable @ReadOnlyComposable get() = LocalColors.current

    /** For what is drawn in the colours of another app. */
    val dark: Boolean @Composable @ReadOnlyComposable get() = LocalColors.current === Dark

    /** Tablets and landscape: the laptop half of the drawings. */
    val wide: Boolean @Composable @ReadOnlyComposable get() = room >= 768.dp

    /** Room for the third column and the numbers beside the hero. */
    val widest: Boolean @Composable @ReadOnlyComposable get() = room >= 1024.dp

    private val room: Dp @Composable @ReadOnlyComposable get() =
        LocalPane.current ?: LocalWindowInfo.current.containerDpSize.width
}

@Composable
fun HqTheme(dark: Boolean, content: @Composable () -> Unit) {
    val colors = if (dark) Dark else Light
    // For the few Material parts in use: the bottom sheet and the clock.
    val scheme = (if (dark) darkColorScheme() else lightColorScheme()).copy(
        primary = colors.ink,
        onPrimary = colors.page,
        primaryContainer = colors.selected,
        onPrimaryContainer = colors.ink,
        background = colors.page,
        onBackground = colors.ink,
        surface = colors.page,
        onSurface = colors.ink,
        onSurfaceVariant = colors.inkSecond,
        surfaceContainerHighest = colors.soft,
        surfaceContainerLow = colors.popover,
        outline = colors.line,
    )
    MaterialTheme(colorScheme = scheme) {
        CompositionLocalProvider(
            LocalColors provides colors,
            LocalContentColor provides colors.ink,
            LocalTextStyle provides Type.body,
            LocalIndication provides Press(colors.ink),
            content = content,
        )
    }
}

/** What is pressed shrinks a little, and what the keyboard is on gets a ring. No ripple. */
private data class Press(private val ring: Color) : IndicationNodeFactory, Indication {
    override fun create(interactionSource: InteractionSource): DelegatableNode = PressNode(interactionSource, ring)
}

private class PressNode(private val source: InteractionSource, private val ring: Color) :
    Modifier.Node(), DrawModifierNode {
    private val pressed = Animatable(0f)
    private var focused = false

    override fun onAttach() {
        coroutineScope.launch {
            source.interactions.collect { interaction ->
                when (interaction) {
                    is PressInteraction.Press -> launch { pressed.animateTo(1f, tween(120)) }
                    is PressInteraction.Release, is PressInteraction.Cancel -> launch { pressed.animateTo(0f, tween(120)) }
                    is FocusInteraction.Focus -> focus(true)
                    is FocusInteraction.Unfocus -> focus(false)
                }
            }
        }
    }

    private fun focus(on: Boolean) {
        focused = on
        invalidateDraw()
    }

    override fun ContentDrawScope.draw() {
        scale(1f - 0.03f * pressed.value) { this@draw.drawContent() }
        if (focused) {
            val radius = minOf(size.minDimension / 2, 14.dp.toPx().coerceAtLeast(if (size.width < size.height * 1.5f) size.minDimension / 2 else 0f))
            drawRoundRect(ring, cornerRadius = CornerRadius(radius), style = Stroke(2.dp.toPx()))
        }
    }
}
