package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.HqException

private fun number(size: Int, line: Int, spacing: Float) = TextStyle(
    fontFamily = Geist,
    fontWeight = FontWeight.SemiBold,
    fontSize = size.sp,
    lineHeight = line.sp,
    letterSpacing = spacing.em,
)

private val Phone = number(104, 98, -0.045f)
private val Laptop = number(136, 128, -0.045f)
private val PhoneList = number(80, 75, -0.05f)
private val LaptopList = number(96, 90, -0.05f)

/**
 * The one number of a screen, with what it counts and what it is compared to. A [list] has a smaller
 * one, so its rows start sooner.
 */
@Composable
fun Hero(
    value: String,
    label: String,
    modifier: Modifier = Modifier,
    danger: Boolean = false,
    list: Boolean = false,
    side: (@Composable () -> Unit)? = null,
    note: (@Composable () -> Unit)? = null,
) {
    val wide = Hq.wide
    val room = LocalWindowInfo.current.containerDpSize.width.value - 40
    val style = when {
        list -> if (wide) LaptopList else PhoneList
        else -> if (wide) Laptop else Phone
    }.fitting(value.length, if (list) 0.8f else 0.6f, room, LocalDensity.current.fontScale)
    Row(
        modifier.column().padding(top = if (wide) 32.dp else if (list) 16.dp else 20.dp),
        Arrangement.SpaceBetween,
        Alignment.Bottom,
    ) {
        FlowRow(
            Modifier.weight(1f, fill = false).semantics(mergeDescendants = true) { heading() },
            Arrangement.spacedBy(if (wide) 18.dp else 12.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            Text(value, color = if (danger) Hq.colors.danger else Color.Unspecified, style = style, maxLines = 1, softWrap = false)
            Column(Modifier.padding(bottom = if (wide) 14.dp else if (list) 8.dp else 10.dp)) {
                Text(label, style = if (wide) Type.big else Type.hero)
                if (note != null) Row(Modifier.padding(top = 5.dp)) { note() }
            }
        }
        if (side != null && Hq.widest) {
            Row(Modifier.padding(bottom = 14.dp), Arrangement.spacedBy(20.dp), Alignment.CenterVertically) { side() }
        }
    }
}

/** The line under the label of a hero. */
@Composable
fun Note(text: String, icon: ImageVector? = null, iconColor: Color = Hq.colors.inkSecond, color: Color = Hq.colors.inkSecond, strong: Boolean = false) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) Icon(icon, null, Modifier.size(17.dp), iconColor)
        Text(text, color = color, style = if (strong) Type.strong else Type.body)
    }
}

@Composable
fun Change(delta: Long?) {
    val say = LocalSay.current
    val c = Hq.colors
    when {
        // Nothing to compare with: the first days.
        delta == null -> Note(stringResource(R.string.first_check))
        delta == 0L -> Note(stringResource(if (Hq.wide) R.string.same_long else R.string.same), Icons.Minus)
        else -> {
            val up = delta > 0
            val number = say.count(kotlin.math.abs(delta))
            val text = stringResource(
                if (Hq.wide) { if (up) R.string.up_long else R.string.down_long } else if (up) R.string.up else R.string.down,
                number,
            )
            Note(text, if (up) Icons.TrendingUp else Icons.TrendingDown, if (up) c.ok else c.danger)
        }
    }
}

/** Says that what is on screen is old, and from when. */
@Composable
fun Staleness(reason: HqException, at: Long) {
    val c = Hq.colors
    Note(oldSince(reason, at), Icons.WifiOff, c.danger, c.danger, strong = true)
}

@Composable
fun oldSince(reason: HqException, at: Long): String =
    stringResource(if (isOffline(reason)) R.string.offline_since else R.string.failed_since, LocalSay.current.since(at, System.currentTimeMillis()))
