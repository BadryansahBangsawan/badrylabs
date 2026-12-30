package com.badrylabs.hq.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** The 1040 dp column of the drawing on a tablet, 20 dp from the edges on a phone. */
@Composable
fun Modifier.column(phone: Dp = 20.dp): Modifier =
    if (Hq.wide) sides().padding(horizontal = 32.dp).widthIn(max = 1040.dp).fillMaxWidth() else padding(horizontal = phone).fillMaxWidth()

/** The phone's text is so large that one line no longer holds a name. */
val largeText: Boolean @Composable get() = LocalDensity.current.fontScale > 1.3f

enum class Look {
    Plain,
    Ok,
    Danger,
    Fresh,

    /** Nobody knows how it ended. */
    Unsure,
}

@Composable
fun RowIcon(icon: ImageVector, look: Look = Look.Plain, name: String? = null) {
    val c = Hq.colors
    val (back, front) = when (look) {
        Look.Plain -> c.soft to c.ink
        Look.Ok -> c.soft to c.ok
        Look.Danger -> c.dangerSoft to c.danger
        Look.Fresh -> c.fresh to Color.White
        Look.Unsure -> Color.Transparent to c.ink
    }
    val dashes = if (look != Look.Unsure) Modifier else Modifier.drawBehind {
        val width = 2.dp.toPx()
        drawRoundRect(
            c.inkSecond,
            Offset(width / 2, width / 2),
            Size(size.width - width, size.height - width),
            CornerRadius(13.dp.toPx()),
            Stroke(width, pathEffect = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 4.dp.toPx()))),
        )
    }
    Box(Modifier.size(44.dp).background(back, RoundedCornerShape(14.dp)).then(dashes), Alignment.Center) {
        Icon(icon, name, Modifier.size(19.dp), front)
    }
}

/** The two lines of a row. A long title is cut at normal text size and goes on below at a large one. */
@Composable
fun RowScope.RowText(title: String, note: String? = null, noteColor: Color = Hq.colors.inkSecond) {
    val lines = if (largeText) 6 else 1
    Column(Modifier.weight(1f)) {
        Text(title, style = Type.strong, maxLines = lines, overflow = TextOverflow.Ellipsis)
        if (!note.isNullOrEmpty()) {
            Spacer(Modifier.height(3.dp))
            Text(note, style = Type.second, color = noteColor, maxLines = lines, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
fun Chevron() = Icon(Icons.ChevronRight, null, Modifier.size(18.dp), Hq.colors.inkSecond)

/** One row of a list, with a line above it unless it is the first. */
@Composable
fun ListRow(
    first: Boolean,
    modifier: Modifier = Modifier,
    height: Dp = 72.dp,
    onClick: (() -> Unit)? = null,
    label: String? = null,
    /** It is open beside the list. */
    chosen: Boolean = false,
    content: @Composable RowScope.() -> Unit,
) {
    if (!first) Rule()
    val soft = Hq.colors.soft
    Row(
        modifier
            .fillMaxWidth()
            .then(
                if (!chosen) Modifier else {
                    Modifier.semantics { selected = true }.drawBehind {
                        val out = 12.dp.toPx()
                        drawRoundRect(soft, Offset(-out, 0f), Size(size.width + 2 * out, size.height), CornerRadius(18.dp.toPx()))
                    }
                },
            )
            .then(
                if (onClick == null) Modifier.semantics(mergeDescendants = true) {} else {
                    Modifier.clip(RoundedCornerShape(14.dp)).clickable(role = Role.Button, onClickLabel = label, onClick = onClick)
                },
            )
            .heightIn(min = height)
            .padding(vertical = 8.dp),
        Arrangement.spacedBy(14.dp),
        Alignment.CenterVertically,
        content,
    )
}

@Composable
fun Rule() = Box(Modifier.fillMaxWidth().height(1.dp).background(Hq.colors.line))

@Composable
fun Section(title: String, modifier: Modifier = Modifier, side: (@Composable () -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier) {
        Row(Modifier.fillMaxWidth().heightIn(min = 44.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Text(title, Modifier.weight(1f, fill = false).semantics { heading() }, style = Type.section)
            side?.invoke()
        }
        content()
    }
}

@Composable
fun Quiet(text: String, modifier: Modifier = Modifier) = Text(text, modifier, Hq.colors.inkSecond, style = Type.small)

enum class Kind { Main, Quiet, Danger }

/** A pill. While [busy] it says so and takes no second tap. */
@Composable
fun Pill(
    text: String,
    modifier: Modifier = Modifier,
    kind: Kind = Kind.Main,
    icon: ImageVector? = null,
    busy: Boolean = false,
    enabled: Boolean = true,
    small: Boolean = false,
    color: Color = Color.Unspecified,
    onClick: () -> Unit,
) {
    val c = Hq.colors
    val (back, front) = when (kind) {
        Kind.Main -> c.ink to c.page
        Kind.Quiet -> c.soft to c.ink
        Kind.Danger -> c.dangerFill to Color.White
    }
    val ink = if (color == Color.Unspecified) front else color
    val alpha = if (busy || !enabled) 0.6f else 1f
    Row(
        modifier
            .graphicsLayer { this.alpha = alpha }
            .clip(CircleShape)
            .clickable(enabled = enabled && !busy, role = Role.Button, onClick = onClick)
            .background(back)
            .heightIn(min = if (small) 44.dp else 54.dp)
            .padding(horizontal = if (small) 18.dp else 22.dp, vertical = 8.dp),
        Arrangement.spacedBy(if (small) 8.dp else 9.dp, Alignment.CenterHorizontally),
        Alignment.CenterVertically,
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(if (small) 16.dp else 18.dp), ink)
        Text(text, color = ink, style = if (small) Type.smallStrong else Type.base, textAlign = TextAlign.Center)
    }
}

/** Only an icon in a circle; [name] is what TalkBack says. */
@Composable
fun RoundButton(
    icon: ImageVector,
    name: String,
    modifier: Modifier = Modifier,
    back: Color = Hq.colors.soft,
    front: Color = Hq.colors.ink,
    onClick: () -> Unit,
) {
    Box(
        modifier
            .size(44.dp)
            .clip(CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .background(back)
            .semantics { contentDescription = name },
        Alignment.Center,
    ) { Icon(icon, null, Modifier.size(19.dp), front) }
}

/**
 * The background of the chosen item in a row of choices. It is drawn by the row and travels from the
 * old place to the new one; only the drawing reads it, so nothing is composed on the way.
 */
class Marker(private val scope: CoroutineScope) {
    private val left = Animatable(0f)
    private val width = Animatable(0f)
    private var known = false

    fun moveTo(x: Float, w: Float) {
        if (known && left.targetValue == x && width.targetValue == w) return
        val first = !known
        known = true
        scope.launch { if (first) left.snapTo(x) else left.animateTo(x, Bounce) }
        scope.launch { if (first) width.snapTo(w) else width.animateTo(w, Bounce) }
    }

    fun row(color: Color, inset: Dp) = Modifier.drawBehind {
        val y = inset.toPx()
        val height = size.height - 2 * y
        if (width.value > 0) drawRoundRect(color, Offset(left.value, y), Size(width.value, height), CornerRadius(height / 2))
    }

    fun item(chosen: Boolean, inset: Float) = if (!chosen) Modifier else {
        Modifier.onPlaced { moveTo(it.positionInParent().x + inset, it.size.width.toFloat()) }
    }

    companion object {
        /** The spring of the web dashboard: a touch too far, then back. */
        val Bounce = spring<Float>(dampingRatio = 0.72f, stiffness = 380f)
    }
}

@Composable
fun rememberMarker(): Marker {
    val scope = rememberCoroutineScope()
    return remember { Marker(scope) }
}

/** One of a few, side by side. */
@Composable
fun <T> Segments(options: List<Pair<T, String>>, chosen: T, onChoose: (T) -> Unit, modifier: Modifier = Modifier) {
    val marker = rememberMarker()
    val inset = with(LocalDensity.current) { 2.dp.toPx() }
    val c = Hq.colors
    // Side by side the names would be cut at a large text size: then they stand below each other.
    if (largeText) {
        Column(modifier.fillMaxWidth().background(c.soft, RoundedCornerShape(24.dp)).padding(2.dp).selectableGroup()) {
            for ((value, name) in options) {
                Segment(name, value == chosen, Modifier.fillMaxWidth().background(if (value == chosen) c.selected else Color.Transparent, RoundedCornerShape(22.dp))) { onChoose(value) }
            }
        }
        return
    }
    Row(
        modifier.fillMaxWidth().background(c.soft, CircleShape).then(marker.row(c.selected, 2.dp)).padding(2.dp).selectableGroup(),
    ) {
        for ((value, name) in options) {
            Segment(name, value == chosen, Modifier.weight(1f).then(marker.item(value == chosen, inset))) { onChoose(value) }
        }
    }
}

@Composable
private fun Segment(name: String, chosen: Boolean, modifier: Modifier, onClick: () -> Unit) = Box(
    modifier.clip(CircleShape).selectable(chosen, role = Role.RadioButton, onClick = onClick).heightIn(min = 44.dp).padding(4.dp),
    Alignment.Center,
) { Text(name, style = if (chosen) Type.smallStrong else Type.small, textAlign = TextAlign.Center) }

/** The chips above a list. */
@Composable
fun Chip(name: String, chosen: Boolean, onClick: () -> Unit) {
    val c = Hq.colors
    Box(
        Modifier
            .clip(CircleShape)
            .selectable(chosen, role = Role.Tab, onClick = onClick)
            .background(if (chosen) c.ink else c.soft)
            .heightIn(min = 44.dp)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        Alignment.Center,
    ) { Text(name, color = if (chosen) c.page else c.ink, style = if (chosen) Type.smallStrong else Type.small) }
}

/** A row that is one switch: the whole width can be tapped. */
@Composable
fun SwitchRow(first: Boolean, icon: ImageVector, title: String, note: String?, on: Boolean, problem: String? = null, onChange: (Boolean) -> Unit) {
    val c = Hq.colors
    val at by animateFloatAsState(if (on) 1f else 0f, tween(150), label = "switch")
    if (!first) Rule()
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).toggleable(on, role = Role.Switch, onValueChange = onChange)
            .heightIn(min = 67.dp).padding(vertical = 8.dp),
        Arrangement.spacedBy(14.dp),
        Alignment.CenterVertically,
    ) {
        RowIcon(icon)
        RowText(title, problem ?: note, if (problem == null) c.inkSecond else c.danger)
        Box(
            Modifier.size(52.dp, 32.dp).drawBehind {
                drawRoundRect(if (on) c.ink else c.neutral, cornerRadius = CornerRadius(size.height / 2))
                val radius = 13.dp.toPx()
                val x = 3.dp.toPx() + radius + at * 20.dp.toPx()
                drawCircle(if (on) c.page else Color.White, radius, Offset(x, size.height / 2))
            },
        )
    }
}

/** What went wrong, said aloud when it appears. */
@Composable
fun Problem(text: String?, modifier: Modifier = Modifier) {
    if (text == null) return
    Row(
        modifier.padding(top = 8.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Assertive },
        Arrangement.spacedBy(7.dp),
    ) {
        Icon(Icons.CircleAlert, null, Modifier.size(16.dp), Hq.colors.danger)
        Text(text, color = Hq.colors.danger, style = Type.secondStrong)
    }
}

/** One tile, one sentence, one way on. Every state without content looks like this. */
@Composable
fun Message(title: String, text: String, tile: @Composable () -> Unit, above: Dp = 204.dp, action: (@Composable () -> Unit)? = null) {
    Column(
        Modifier.fillMaxWidth().padding(top = above).padding(horizontal = 20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        tile()
        Text(title, Modifier.padding(top = 16.dp).widthIn(max = 350.dp).semantics { heading() }, style = Type.big, textAlign = TextAlign.Center)
        Text(text, Modifier.padding(top = 6.dp, bottom = 16.dp).widthIn(max = 310.dp), Hq.colors.inkSecond, style = Type.body, textAlign = TextAlign.Center)
        action?.invoke()
    }
}

@Composable
fun Tile(icon: ImageVector, color: Color = Hq.colors.ink) = Box(
    Modifier.size(72.dp).background(Hq.colors.soft, RoundedCornerShape(22.dp)),
    Alignment.Center,
) { Icon(icon, null, Modifier.size(32.dp), color) }

@Composable
fun LoadFailed(text: String, onRetry: () -> Unit, title: String = stringResource(R.string.load_failed)) = Message(
    title,
    text,
    { Tile(Icons.CloudOff) },
) { Pill(stringResource(R.string.retry), icon = Icons.RefreshCw, onClick = onRetry) }

@Composable
fun Bone(modifier: Modifier, radius: Dp = 100.dp) = Box(modifier.background(Hq.colors.soft, RoundedCornerShape(radius)))

@Composable
fun BoneRows() = repeat(3) {
    Row(Modifier.fillMaxWidth().height(84.dp), Arrangement.spacedBy(14.dp)) {
        Bone(Modifier.size(48.dp), 14.dp)
        Column(Modifier.weight(1f).padding(top = 6.dp)) {
            Bone(Modifier.size(120.dp, 16.dp))
            Spacer(Modifier.height(8.dp))
            Bone(Modifier.size(80.dp, 12.dp))
        }
        Bone(Modifier.padding(top = 12.dp).size(40.dp, 24.dp), 10.dp)
    }
}

/** The shape of what is coming, at the same places. */
@Composable
fun Loading(chart: Boolean) {
    val name = stringResource(R.string.loading)
    Column(Modifier.clearAndSetSemantics { contentDescription = name }, horizontalAlignment = Alignment.CenterHorizontally) {
        Column(Modifier.column().padding(top = if (chart) 24.dp else 16.dp)) {
            Bone(if (chart) Modifier.size(150.dp, 84.dp) else Modifier.size(120.dp, 75.dp), 28.dp)
            if (chart) Bone(Modifier.padding(top = 12.dp).size(180.dp, 18.dp))
        }
        if (chart) Box(Modifier.padding(top = 66.dp).fillMaxWidth().height(142.dp).background(Hq.colors.chartArea))
        Column(Modifier.column().padding(top = 46.dp)) { BoneRows() }
    }
}

/** The number of digits decides how large a number may be, so it never leaves the screen. */
fun TextStyle.fitting(digits: Int, factor: Float, room: Float, fontScale: Float): TextStyle {
    val largest = room / (digits.coerceAtLeast(1) * factor) / fontScale
    if (largest >= fontSize.value) return this
    val ratio = largest / fontSize.value
    return copy(fontSize = fontSize * ratio, lineHeight = lineHeight * ratio)
}
