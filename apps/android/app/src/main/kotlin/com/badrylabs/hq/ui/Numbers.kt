package com.badrylabs.hq.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.OpsMetric
import kotlin.math.roundToInt

/** A number under the line of a page. */
class Measure(
    val name: String,
    val icon: ImageVector,
    /** `null`: nobody knows it. */
    val value: String?,
    val note: String? = null,
)

/** The numbers under the line. The first one is what the hero and the line show. */
@Composable
fun Tiles(measures: List<Measure>) {
    // The first day: a row of dashes says nothing the headline does not say.
    if (measures.all { it.value == null }) return
    val columns = if (Hq.widest) 6 else if (largeText && !Hq.wide) 2 else 3
    TileGrid(measures.size, columns, Modifier.column(phone = 16.dp).padding(top = if (Hq.wide) 22.dp else 18.dp), gap = if (Hq.wide) 8.dp else 6.dp) { i, modifier ->
        val measure = measures[i]
        NumberTile(measure.value ?: "–", measure.name, measure.icon, modifier.semantics(mergeDescendants = true) {}, here = i == 0, note = measure.note)
    }
}

/** Equal places next to each other, every row as high as its highest one. */
@Composable
private fun TileGrid(count: Int, columns: Int, modifier: Modifier, gap: Dp, tile: @Composable (Int, Modifier) -> Unit) {
    Column(modifier, Arrangement.spacedBy(gap)) {
        for (row in (0 until count).chunked(columns)) {
            Row(Modifier.height(IntrinsicSize.Max), Arrangement.spacedBy(gap)) {
                for (i in row) tile(i, Modifier.weight(1f).fillMaxHeight())
                repeat(columns - row.size) { Box(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun NumberTile(value: String, name: String, icon: ImageVector?, modifier: Modifier, here: Boolean, note: String? = null, inPanel: Boolean = false, onPick: (() -> Unit)? = null) {
    val c = Hq.colors
    val wide = Hq.wide && !inPanel
    Column(
        modifier
            .then(if (onPick == null) Modifier else Modifier.clip(RoundedCornerShape(if (wide) 22.dp else 20.dp)).selectable(here, role = Role.RadioButton, onClick = onPick))
            .background(if (here) c.soft else Color.Transparent, RoundedCornerShape(if (wide) 22.dp else 20.dp))
            .padding(if (wide) 16.dp else 14.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (wide && icon != null) Icon(icon, null, Modifier.size(17.dp), if (here) c.ink else c.inkSecond)
            Text(value, style = Type.big.copy(fontSize = Type.big.fontSize * if (wide) 1.1f else 0.95f), maxLines = 1, softWrap = false)
        }
        val style = if (wide || inPanel) Type.second else Type.tiny
        Text(name, Modifier.padding(top = 6.dp), c.inkSecond, style = style)
        if (!note.isNullOrEmpty()) Text(note, color = c.inkSecond, style = style)
    }
}

/**
 * Numbers of which one is drawn day by day. Pressing a number with days shows those; a number
 * without them is only a number.
 */
@Composable
fun PickNumbers(
    /** What the numbers are about, for TalkBack. */
    name: String,
    items: List<Pair<OpsMetric, MetricWords>>,
    color: Color,
    /** The WIB day it is. */
    now: String,
    /** In the panel of a business: the bars come first, and there is less room. */
    inPanel: Boolean = false,
    /** Bars that hardly change from day to day need less height. */
    low: Boolean = false,
) {
    val say = LocalSay.current
    val wide = Hq.wide
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val drawable = items.filter { !it.first.series.isNullOrEmpty() }
    val shown = drawable.find { it.first.key == picked } ?: drawable.firstOrNull()
    val chart = @Composable {
        if (shown != null) {
            val height = when {
                inPanel -> 56.dp
                low -> if (wide) 100.dp else 80.dp
                else -> if (wide) 120.dp else 90.dp
            }
            BarChart(say.name(shown.second), shown.first, shown.second.unit, color, now, height, quiet = inPanel)
        }
    }
    val columns = when {
        largeText && (!wide || inPanel) -> 2
        inPanel -> 3
        Hq.widest -> 6
        items.size == 4 && !wide -> 2
        else -> 3
    }
    Column {
        if (inPanel) chart()
        TileGrid(
            items.size,
            columns,
            Modifier.padding(top = if (inPanel) 28.dp else 0.dp).selectableGroup().semantics { contentDescription = name },
            gap = if (wide && !inPanel) 8.dp else 6.dp,
        ) { i, modifier ->
            val (metric, words) = items[i]
            val pick = if (metric.series.isNullOrEmpty()) null else ({ picked = metric.key })
            NumberTile(
                say.metric(metric.value, metric.unit),
                if (wide && !inPanel) say.name(words) else say.shortName(words),
                words.icon,
                if (pick == null) modifier.semantics(mergeDescendants = true) {} else modifier,
                here = items[i] == shown,
                inPanel = inPanel,
                onPick = pick,
            )
        }
        if (!inPanel && shown != null) Box(Modifier.padding(top = 18.dp)) { chart() }
    }
}

/**
 * One bar per day; a tap, a drag or the arrow keys read a day, as on the big line. A flat grey mark
 * is a day with nothing, an empty place a day without data.
 */
@Composable
private fun BarChart(
    label: String,
    metric: OpsMetric,
    unit: UnitWord?,
    color: Color,
    now: String,
    height: Dp,
    /** The line of text under the bars only comes while a day is being read. */
    quiet: Boolean,
) {
    val series = metric.series.orEmpty()
    val c = Hq.colors
    val say = LocalSay.current
    val reading = rememberReading(series.lastIndex)
    val day = series[reading.day]
    val said = stringResource(R.string.read_day, if (day.date == now) stringResource(R.string.today) else say.day(day.date), say.metric(day.value, metric.unit, unit))
    val dim by animateFloatAsState(if (reading.older) 0.4f else 1f, tween(200), label = "other days")
    val gap = if (Hq.wide && !quiet) 8.dp else 4.dp
    Column {
        Box(
            Modifier.fillMaxWidth().height(height).reads(reading, stringResource(R.string.per_day, label), said).drawBehind {
                val most = series.maxOf { it.value ?: 0.0 }.coerceAtLeast(1.0)
                val room = gap.toPx()
                val width = (size.width - room * (series.size - 1)) / series.size
                val radius = CornerRadius(minOf(4.dp.toPx(), width / 2))
                series.forEachIndexed { i, (_, value) ->
                    if (value == null) return@forEachIndexed
                    val tall = (size.height * (value / most).toFloat()).coerceAtLeast(5.dp.toPx())
                    drawRoundRect(if (value > 0) color else c.neutral, Offset(i * (width + room), size.height - tall), Size(width, tall), radius, alpha = if (i == reading.day) 1f else dim)
                }
                if (reading.focused) {
                    val out = 4.dp.toPx()
                    drawRoundRect(c.ink, Offset(-out, -out), Size(size.width + 2 * out, size.height + 2 * out), CornerRadius(8.dp.toPx()), Stroke(2.dp.toPx()))
                }
            },
        )
        ReadLine(
            first = if (quiet || reading.older || series.size == 1) null else say.day(series.first().date),
            text = said.takeIf { !quiet || reading.older },
            at = if (reading.older && reading.last > 0) reading.day.toFloat() / reading.last else 1f,
            Modifier.padding(top = if (quiet) 4.dp else 10.dp),
        )
    }
}

/** The day that is read, right under its bar, and the first day at the left edge. It keeps its height. */
@Composable
private fun ReadLine(first: String?, text: String?, at: Float, modifier: Modifier) = Layout(
    {
        Text(text ?: " ", style = Type.secondStrong, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (first != null) Text(first, color = Hq.colors.inkSecond, style = Type.second, maxLines = 1)
    },
    modifier.fillMaxWidth().clearAndSetSemantics {},
) { measurables, constraints ->
    val placed = measurables.map { it.measure(constraints.copy(minWidth = 0)) }
    layout(constraints.maxWidth, placed.maxOf { it.height }) {
        placed[0].place(((constraints.maxWidth - placed[0].width) * at).roundToInt(), 0)
        placed.getOrNull(1)?.takeIf { it.width + placed[0].width < constraints.maxWidth }?.place(0, 0)
    }
}

/** A name, its number and how much of the whole that is. */
@Composable
fun BarRow(name: String, value: String, share: Double?, color: Color = Hq.colors.ink, danger: Boolean = false) {
    val c = Hq.colors
    Column(Modifier.semantics(mergeDescendants = true) {}.padding(vertical = 11.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Text(name, Modifier.weight(1f), style = Type.body, maxLines = if (largeText) 3 else 1, overflow = TextOverflow.Ellipsis)
            Text(value, color = if (danger) c.danger else Color.Unspecified, style = Type.smallStrong)
        }
        Box(Modifier.padding(top = 9.dp).fillMaxWidth().height(8.dp).clip(CircleShape).background(c.soft)) {
            if (share != null && share > 0) {
                Box(Modifier.widthIn(min = 8.dp).fillMaxWidth(share.coerceAtMost(1.0).toFloat()).fillMaxHeight().background(if (danger) c.dangerFill else color, CircleShape))
            }
        }
    }
}

/** A row whose number is the point. */
@Composable
fun ValueRow(
    first: Boolean,
    title: String,
    value: String,
    icon: ImageVector? = null,
    look: Look = Look.Plain,
    /** Nothing to do: the number steps back. */
    calm: Boolean = false,
    onClick: (() -> Unit)? = null,
) = ListRow(first, onClick = onClick) {
    if (icon != null) RowIcon(icon, look)
    Text(title, Modifier.weight(1f), style = Type.strong)
    Text(value, color = if (calm) Hq.colors.inkSecond else Color.Unspecified, style = Type.strong)
    if (onClick != null) Chevron()
}

/** One part of the page of an app. */
class Cell(
    /** The whole width of a tablet instead of half of it. */
    val wide: Boolean = false,
    val content: @Composable () -> Unit,
)

/** Parts below each other on a phone, two beside each other on a tablet. */
@Composable
fun DetailGrid(cells: List<Cell>, top: Dp = 34.dp, wideTop: Dp = 42.dp, gap: Dp = 30.dp, wideGap: Dp = 42.dp) {
    if (cells.isEmpty()) return
    if (!Hq.wide) {
        Column(Modifier.column().padding(top = top), Arrangement.spacedBy(gap)) { for (cell in cells) cell.content() }
        return
    }
    Column(Modifier.column().padding(top = wideTop), Arrangement.spacedBy(wideGap)) {
        var next = 0
        while (next < cells.size) {
            val left = cells[next++]
            if (left.wide) {
                left.content()
                continue
            }
            val right = cells.getOrNull(next)?.takeIf { !it.wide }?.also { next++ }
            Row(horizontalArrangement = Arrangement.spacedBy(64.dp)) {
                Box(Modifier.weight(1f)) { left.content() }
                Box(Modifier.weight(1f)) { right?.content?.invoke() }
            }
        }
    }
}

/** A part that is on its way, about as high as it will be. */
@Composable
fun BoneSection(rows: Int = 0, bars: Int = 0) = Column {
    Box(Modifier.heightIn(min = 44.dp), Alignment.CenterStart) { Bone(Modifier.size(112.dp, 16.dp)) }
    repeat(rows) {
        Row(Modifier.height(73.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            Bone(Modifier.size(44.dp), 14.dp)
            Bone(Modifier.size(128.dp, 16.dp))
        }
    }
    repeat(bars) {
        Column(Modifier.height(57.dp).padding(top = 10.dp)) {
            Bone(Modifier.size(96.dp, 12.dp))
            Bone(Modifier.padding(top = 13.dp).fillMaxWidth().height(8.dp))
        }
    }
}
