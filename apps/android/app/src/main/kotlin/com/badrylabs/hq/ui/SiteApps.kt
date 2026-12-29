package com.badrylabs.hq.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.verticalDrag
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.Site
import com.badrylabs.hq.api.SiteApp
import com.badrylabs.hq.api.SiteDraft
import com.badrylabs.hq.nav.Destination
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

@Composable
fun nameOf(status: SiteApp.Status) = stringResource(
    when (status) {
        SiteApp.Status.shown -> R.string.status_shown
        SiteApp.Status.soon -> R.string.status_soon
        SiteApp.Status.building -> R.string.status_building
        SiteApp.Status.hidden -> R.string.status_hidden
    },
)

/** The apps in the order visitors see them. A row opens its words, the handle moves it. */
@Composable
fun SiteApps(site: Site, only: AppSlug?, work: Work, action: @Composable () -> Unit) {
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val saved = remember(site.draft) { inOrder(site.draft.apps) }
    // The order on screen while it is on its way to the server.
    var order by remember { mutableStateOf<List<AppSlug>?>(null) }
    var turn by remember { mutableIntStateOf(0) }
    val apps = order?.mapNotNull { slug -> saved.find { it.slug == slug } } ?: saved
    var picked by remember { mutableStateOf<AppSlug?>(null) }
    var said by remember { mutableStateOf("") }
    val resources = androidx.compose.ui.platform.LocalResources.current

    fun move(from: Int, to: Int) {
        val app = apps.getOrNull(from) ?: return
        if (to == from || to !in apps.indices) return
        val next = apps.moved(from, to)
        val mine = ++turn
        order = next.map { it.slug }
        said = resources.getString(R.string.moved_to, app.slug.title, to + 1, apps.size)
        scope.launch {
            work.saveOrder(SiteDraft(next.mapIndexed { place, row -> row.copy(order = place) }))
            if (mine == turn) order = null
        }
    }

    var held by remember { mutableIntStateOf(-1) }
    var target by remember { mutableIntStateOf(-1) }
    var dragged by remember { mutableFloatStateOf(0f) }
    var rowHeight by remember { mutableIntStateOf(0) }
    val drop by rememberUpdatedState<(Int, Int) -> Unit>(::move)
    val clicks = remember(site) { site.visits.clicks.associate { it.app to it.count } }

    Section(stringResource(R.string.apps_on_site), side = action) {
        Box(Modifier.semantics { liveRegion = LiveRegionMode.Assertive; contentDescription = said })
        for ((place, app) in apps.withIndex().filter { only == null || it.value.slug == only }) {
            // The others make room while one is on its way.
            val by = when {
                held < 0 || place == held -> 0
                place in (held + 1)..target -> -rowHeight
                place in target until held -> rowHeight
                else -> 0
            }
            val shift by animateFloatAsState(by.toFloat(), if (held < 0) tween(0) else tween(200), label = "room")
            val isHeld = held == place
            val open = picked == app.slug && only == null
            val moveName = stringResource(R.string.move_named, app.slug.title, place + 1, apps.size)
            val up = stringResource(R.string.move_up, app.slug.title)
            val down = stringResource(R.string.move_down, app.slug.title)
            Column(
                Modifier
                    .zIndex(if (isHeld) 1f else 0f)
                    .graphicsLayer { translationY = if (isHeld) dragged else shift }
                    .background(Hq.colors.page)
                    .onSizeChanged { rowHeight = it.height },
            ) {
                if (place > 0 && only == null) Rule()
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    SiteRow(app, clicks[app.slug] ?: 0, open, Modifier.weight(1f))
                    if (open) {
                        RoundButton(Icons.ArrowUp, up, back = Hq.colors.page) { move(place, place - 1) }
                        RoundButton(Icons.ArrowDown, down, back = Hq.colors.page) { move(place, place + 1) }
                    }
                    if (only == null) {
                        Box(
                            Modifier
                                .offset(x = 13.dp)
                                .size(44.dp)
                                .clip(CircleShape)
                                .pointerInput(place, apps.size) {
                                    awaitEachGesture {
                                        val first = awaitFirstDown()
                                        var far = 0f
                                        var moving = false
                                        val done = verticalDrag(first.id) {
                                            far += it.positionChange().y
                                            if (!moving && abs(far) < viewConfiguration.touchSlop) return@verticalDrag
                                            if (!moving) {
                                                moving = true
                                                held = place
                                                target = place
                                                haptic.performHapticFeedback(HapticFeedbackType.GestureThresholdActivate)
                                            }
                                            it.consume()
                                            dragged = far
                                            val to = (place + far / rowHeight).roundToInt().coerceIn(0, apps.size - 1)
                                            if (to != target) {
                                                target = to
                                                haptic.performHapticFeedback(HapticFeedbackType.SegmentTick)
                                            }
                                        }
                                        val to = target
                                        held = -1
                                        target = -1
                                        dragged = 0f
                                        if (moving && done) drop(place, to)
                                    }
                                }
                                .clickable(role = Role.Button) { picked = if (open) null else app.slug }
                                .semantics {
                                    contentDescription = moveName
                                    customActions = listOf(
                                        CustomAccessibilityAction(up) { move(place, place - 1); true },
                                        CustomAccessibilityAction(down) { move(place, place + 1); true },
                                    )
                                },
                            Alignment.Center,
                        ) { Icon(Icons.GripVertical, null, Modifier.size(18.dp), Hq.colors.inkSecond) }
                    }
                }
            }
        }
    }
}

@Composable
private fun SiteRow(app: SiteApp, clicks: Long, narrow: Boolean, modifier: Modifier) {
    val nav = LocalNav.current
    val shown = app.status == SiteApp.Status.shown
    val icon = when (app.status) {
        SiteApp.Status.shown -> Icons.Eye
        SiteApp.Status.soon -> Icons.Clock
        SiteApp.Status.building -> Icons.Hammer
        SiteApp.Status.hidden -> Icons.EyeOff
    }
    val status = @Composable {
        Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, Modifier.size(17.dp), if (shown) Hq.colors.ok else Hq.colors.inkSecond)
            Quiet(nameOf(app.status))
        }
    }
    Row(
        modifier.clip(RoundedCornerShape(14.dp)).clickable(role = Role.Button) { nav.open(Destination.EditApp(app.slug)) }
            .heightIn(min = if (Hq.wide) 66.dp else 64.dp).padding(vertical = 8.dp),
        Arrangement.spacedBy(14.dp),
        Alignment.CenterVertically,
    ) {
        AppLogo(app.slug, 44.dp, 12.dp)
        Column(Modifier.weight(1f)) {
            Text(app.slug.title, style = Type.strong, maxLines = if (largeText) 2 else 1, overflow = TextOverflow.Ellipsis)
            if (largeText) status()
        }
        if (!narrow && !largeText) {
            status()
            if (Hq.wide) Text(stringResource(R.string.clicks, LocalSay.current.short(clicks)), Modifier.padding(start = 8.dp), style = Type.strong)
        }
    }
}
