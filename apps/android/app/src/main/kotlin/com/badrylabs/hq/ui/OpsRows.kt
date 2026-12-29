package com.badrylabs.hq.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.OpsAccount
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.OpsRow
import com.badrylabs.hq.control.isStopped

/** What to call a row: an account can be without a name. */
@Composable
fun nameOf(row: OpsRow): String =
    row.name.trim().ifEmpty { (row as? OpsAccount)?.email?.ifEmpty { null } ?: stringResource(R.string.no_name) }

@Composable
fun roleOf(role: OpsAccount.Role) = stringResource(
    when (role) {
        OpsAccount.Role.owner -> R.string.role_owner
        OpsAccount.Role.admin -> R.string.role_admin
        OpsAccount.Role.employee -> R.string.role_employee
        OpsAccount.Role.user -> R.string.role_user
    },
)

/** The first letter of a person, a shop for a business; red once it is stopped. */
@Composable
fun OpsTile(row: OpsRow, size: Dp = 44.dp) {
    val c = Hq.colors
    val stopped = row.isStopped
    val front = if (stopped) c.danger else c.ink
    val business = row is OpsOrganization
    Box(
        Modifier.size(size).background(if (stopped) c.dangerSoft else c.soft, if (business) RoundedCornerShape(14.dp) else CircleShape),
        Alignment.Center,
    ) {
        if (business) {
            Icon(if (stopped) Icons.Snowflake else Icons.Store, null, Modifier.size(size * 0.45f), front)
        } else {
            val name = nameOf(row)
            val first = String(Character.toChars(name.codePointAt(0))).uppercase()
            Text(first, Modifier.semantics { hideFromAccessibility() }, front, style = if (size > 44.dp) Type.big else Type.base)
        }
    }
}

/** When it was last used, or that it is stopped. */
@Composable
fun lastOf(row: OpsRow, now: Long): String {
    val at = when (row) {
        is OpsOrganization -> if (row.isStopped) return stringResource(R.string.filter_frozen) else row.lastActiveAt
        is OpsAccount -> if (row.isStopped) return stringResource(R.string.filter_disabled) else row.lastSignInAt
    }
    return at?.let { LocalSay.current.daysAgo(it, now) }
        ?: stringResource(if (row is OpsOrganization) R.string.not_active_yet else R.string.not_signed_in)
}

/** `role · business`, or the address for an app without businesses. */
@Composable
private fun placeOf(row: OpsAccount): String =
    if (row.organizationName.isNullOrEmpty()) row.email.orEmpty() else "${roleOf(row.role)} · ${row.organizationName}"

/** [text] with the part that says that it is stopped in red. */
@Composable
private fun marked(row: OpsRow, before: String, last: String, after: String): AnnotatedString {
    val red = SpanStyle(Hq.colors.danger, fontWeight = FontWeight.SemiBold)
    return buildAnnotatedString {
        append(before)
        if (row.isStopped) withStyle(red) { append(last) } else append(last)
        append(after)
    }
}

/** One person or business of a list. */
@Composable
fun OpsRowLine(row: OpsRow, first: Boolean, now: Long, chosen: Boolean, onOpen: () -> Unit) {
    val wide = Hq.wide
    val last = lastOf(row, now)
    ListRow(first, height = if (wide) 72.dp else 67.dp, onClick = onOpen, chosen = chosen) {
        OpsTile(row)
        when (row) {
            is OpsAccount -> {
                val place = placeOf(row)
                val note = when {
                    wide -> null
                    row.isStopped -> marked(row, "", last, if (place.isEmpty()) "" else " · $place")
                    else -> AnnotatedString(place.ifEmpty { last })
                }
                Names(nameOf(row), note)
                if (wide) {
                    Text(place, Modifier.weight(1f), Hq.colors.inkSecond, style = Type.small, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(marked(row, "", last, ""), color = Hq.colors.inkSecond, style = Type.small)
                }
            }
            is OpsOrganization -> {
                Names(nameOf(row), if (wide) null else marked(row, "${LocalSay.current.employees(row.employees)} · ", last, ""))
                if (wide) {
                    if (Hq.widest) ActivityBars(row.activity, 14, Modifier.width(150.dp).height(28.dp))
                    Fact(Icons.Users, row.employees, stringResource(R.string.employees))
                    Fact(Icons.MapPin, row.branches, stringResource(R.string.branches))
                    Text(marked(row, "", last, ""), Modifier.width(120.dp), Hq.colors.inkSecond, style = Type.small, textAlign = TextAlign.End)
                }
            }
        }
        Chevron()
    }
}

@Composable
private fun RowScope.Names(title: String, note: AnnotatedString?) {
    val lines = if (largeText) 6 else 1
    androidx.compose.foundation.layout.Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
        Text(title, style = Type.strong, maxLines = lines, overflow = TextOverflow.Ellipsis)
        if (note != null) Text(note, color = Hq.colors.inkSecond, style = Type.second, maxLines = lines, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun Fact(icon: ImageVector, value: Long, name: String) {
    val text = LocalSay.current.count(value)
    Row(Modifier.width(64.dp).semantics(mergeDescendants = true) { contentDescription = "$text $name" }, Arrangement.spacedBy(8.dp, Alignment.End), Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(16.dp), Hq.colors.inkSecond)
        Text(text, Modifier.semantics { hideFromAccessibility() }, style = Type.base, maxLines = 1)
    }
}

/** One bar per day, a grey dot for a day without anything. */
@Composable
fun ActivityBars(days: List<Long>, count: Int, modifier: Modifier) {
    val c = Hq.colors
    Box(
        modifier.drawBehind {
            val shown = List(count) { days.getOrNull(days.size - count + it) ?: 0 }
            val most = shown.max().coerceAtLeast(1)
            val gap = 4.dp.toPx()
            val width = (size.width - gap * (count - 1)) / count
            val radius = CornerRadius(minOf(3.dp.toPx(), width / 2))
            shown.forEachIndexed { i, value ->
                val height = (size.height * value / most).coerceAtLeast(5.dp.toPx())
                drawRoundRect(if (value > 0) c.catatkerja else c.neutral, Offset(i * (width + gap), size.height - height), Size(width, height), radius)
            }
        },
    )
}
