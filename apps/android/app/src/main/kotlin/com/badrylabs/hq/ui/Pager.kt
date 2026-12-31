package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R

/** Which rows of a list are shown, and the way to those before and after. One page needs none. */
@Composable
fun Pager(page: Int, size: Int, total: Long, onPage: (Int) -> Unit) {
    if (total <= size && page <= 1) return
    val say = LocalSay.current
    val from = (page - 1L) * size + 1
    val to = minOf(total, page.toLong() * size)
    Row(Modifier.fillMaxWidth().padding(top = 12.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Quiet(if (from <= to) stringResource(R.string.range, say.count(from), say.count(to), say.count(total)) else "", Modifier.weight(1f))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Step(Icons.ChevronLeft, R.string.previous_page, page > 1) { onPage(page - 1) }
            Step(Icons.ChevronRight, R.string.next_page, to < total) { onPage(page + 1) }
        }
    }
}

@Composable
private fun Step(icon: ImageVector, name: Int, on: Boolean, onClick: () -> Unit) {
    if (on) {
        RoundButton(icon, stringResource(name), onClick = onClick)
    } else {
        // Keeps its place, says nothing.
        Box(Modifier.size(44.dp).graphicsLayer { alpha = 0.5f }.clip(CircleShape), Alignment.Center) {
            Icon(icon, null, Modifier.size(19.dp), Hq.colors.inkSecond)
        }
    }
}
