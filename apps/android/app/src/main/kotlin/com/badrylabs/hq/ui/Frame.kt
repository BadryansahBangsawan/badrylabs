package com.badrylabs.hq.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.layout.PaneScaffoldDirective
import androidx.compose.material3.adaptive.navigation.BackNavigationBehavior
import androidx.compose.material3.adaptive.navigation3.ListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigation3.rememberListDetailSceneStrategy
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.scene.DialogSceneStrategy
import androidx.navigation3.scene.Scene
import androidx.navigation3.scene.SinglePaneSceneStrategy
import androidx.navigation3.ui.NavDisplay
import androidx.compose.ui.window.DialogProperties
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.nav.Destination

/** Everything with the dock lies in this one entry, so the dock stays while its places change. */
private data object Home : NavKey

private const val QUICK = 220

/** From here on a list keeps its place while one of its rows is open. */
private val SIDE_BY_SIDE = 840.dp

/** The whole app of a signed-in owner. */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
fun Frame(nav: Nav, work: Work) {
    val wide = Hq.wide
    val decorators = listOf(rememberSaveableStateHolderNavEntryDecorator<NavKey>(), rememberViewModelStoreNavEntryDecorator<NavKey>())
    val notice by work.notice.collectAsStateWithLifecycle()
    val window = LocalWindowInfo.current.containerDpSize.width
    val stack = listOf(Home) + nav.asides
    // Every detail that lies right on its own list, by that list.
    val pairs: Map<NavKey, NavKey> = if (window < SIDE_BY_SIDE) emptyMap() else {
        stack.zipWithNext().filter { (below, detail) -> nav.isListOf(below as? Destination, detail as Destination) }.toMap()
    }
    val list = maxOf(window / 2, window - PANEL - 24.dp)
    val panes = rememberListDetailSceneStrategy<NavKey>(
        // Back closes the detail, not both.
        backNavigationBehavior = BackNavigationBehavior.PopLatest,
        directive = remember(window) { PaneScaffoldDirective(if (window < SIDE_BY_SIDE) 1 else 2, 0.dp, 1, 0.dp, list, emptyList()) },
    )
    CompositionLocalProvider(LocalNav provides nav) {
        Box(Modifier.fillMaxSize().background(Hq.colors.page)) {
            NavDisplay(
                backStack = stack,
                onBack = { nav.asides.removeLastOrNull() },
                entryDecorators = decorators,
                sceneStrategies = listOf(panes, DialogSceneStrategy(), SinglePaneSceneStrategy()),
                transitionSpec = {
                    // The list stays where it is when its detail comes or goes.
                    if (oneIsPaired()) fadeIn(tween(QUICK)) togetherWith fadeOut(tween(QUICK)) else (slideInHorizontally(tween(QUICK)) { it / 6 } + fadeIn(tween(QUICK))) togetherWith fadeOut(tween(QUICK))
                },
                popTransitionSpec = {
                    if (oneIsPaired()) fadeIn(tween(QUICK)) togetherWith fadeOut(tween(QUICK)) else fadeIn(tween(QUICK)) togetherWith (slideOutHorizontally(tween(QUICK)) { it / 6 } + fadeOut(tween(QUICK)))
                },
                predictivePopTransitionSpec = {
                    fadeIn(tween(QUICK)) togetherWith (scaleOut(targetScale = 0.9f) + fadeOut())
                },
                entryProvider = { key ->
                    val detail = pairs.entries.find { it.value == key }
                    when {
                        key in pairs -> NavEntry(key, metadata = ListDetailSceneStrategy.listPane(key) + ListDetailSceneStrategy.preferredPaneSize(width = list)) {
                            CompositionLocalProvider(LocalPane provides list) {
                                Box(Modifier.consumeWindowInsets(WindowInsets.safeDrawing.only(WindowInsetsSides.End))) {
                                    if (it == Home) Places(nav, work) else Aside(it as Destination, work)
                                }
                            }
                        }
                        detail != null -> NavEntry(key, metadata = ListDetailSceneStrategy.detailPane(detail.key)) { Panel(it as Destination, work, beside = true) }
                        key == Home -> NavEntry(key) { Places(nav, work) }
                        key is Destination.Story || key is Destination.EditApp || key is Destination.Person || key is Destination.Business ->
                            NavEntry(key, metadata = if (wide) DialogSceneStrategy.dialog(PanelProperties) else emptyMap()) { Panel(it as Destination, work) }
                        else -> NavEntry(key) { Aside(it as Destination, work) }
                    }
                },
            )
            // What scrolls away passes under the clock of the phone.
            Spacer(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(Hq.colors.page))
            notice?.let {
                val above = if (wide || nav.asides.isEmpty()) 74.dp else 0.dp
                Toast(it, work::closeNotice, Modifier.align(Alignment.BottomCenter).dockPadding().padding(bottom = above))
            }
        }
    }
}

/** Two panes on one side of the change. */
private fun AnimatedContentTransitionScope<Scene<NavKey>>.oneIsPaired() = initialState.entries.size > 1 || targetState.entries.size > 1

private val PANEL = 480.dp

private val PanelProperties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)

@Composable
private fun Modifier.dockPadding() =
    windowInsetsPadding(WindowInsets.navigationBars).padding(bottom = if (Hq.wide) 16.dp else 12.dp)

/** The five places of the dock, under one bar and one dock. */
@Composable
private fun Places(nav: Nav, work: Work) {
    val bar = remember { Bar() }
    CompositionLocalProvider(LocalBar provides bar) {
        Box(Modifier.fillMaxSize()) {
            NavDisplay(
                backStack = nav.steps,
                onBack = nav::stepBack,
                entryDecorators = listOf(rememberSaveableStateHolderNavEntryDecorator(), rememberViewModelStoreNavEntryDecorator()),
                transitionSpec = { fadeIn(tween(QUICK)) togetherWith fadeOut(tween(QUICK)) },
                popTransitionSpec = { fadeIn(tween(QUICK)) togetherWith fadeOut(tween(QUICK)) },
                predictivePopTransitionSpec = { fadeIn(tween(QUICK)) togetherWith (scaleOut(targetScale = 0.94f) + fadeOut()) },
                entryProvider = { step ->
                    NavEntry(step) {
                        when (it) {
                            is Destination.App -> OverviewPage(it.slug)
                            Destination.Users -> PeoplePage(nav.app)
                            Destination.Announcements -> AnnouncePage(nav.app, null, work)
                            Destination.History -> HistoryPage(nav.app)
                            Destination.Stories -> SitePage(nav.app, work)
                            else -> OverviewPage(null)
                        }
                    }
                },
            )
            // Beside an open detail the places are on screen too; back is for the detail then.
            BackHandler(nav.asides.isNotEmpty()) { nav.asides.removeLastOrNull() }
            TopBar(nav, Modifier.graphicsLayer { translationY = -bar.scrolled().toFloat() }.background(Hq.colors.page))
            Dock(nav, nav.place, Modifier.align(Alignment.BottomCenter))
        }
    }
}

/** What is opened from somewhere else: a way back on a phone, the whole frame on a tablet. */
@Composable
private fun Aside(to: Destination, work: Work) {
    val nav = LocalNav.current
    val title = when (to) {
        Destination.Alerts -> stringResource(R.string.alerts)
        Destination.Settings -> stringResource(R.string.settings)
        Destination.Update -> stringResource(R.string.update_title)
        is Destination.ServerDown -> to.slug.title
        is Destination.App -> to.slug.title
        is Destination.BusinessPeople -> stringResource(R.string.place_users)
        is Destination.Announce -> stringResource(R.string.place_announcements)
        else -> ""
    }
    val content = @Composable {
        when (to) {
            Destination.Alerts -> AlertsPage(nav.app)
            Destination.Settings -> SettingsPage(work)
            Destination.Update -> UpdatePage()
            is Destination.ServerDown -> OverviewPage(to.slug)
            is Destination.App -> OverviewPage(to.slug)
            is Destination.BusinessPeople -> PeoplePage(null, to.id)
            is Destination.Announce -> AnnouncePage(null, to.business, work)
            else -> Unit
        }
    }
    if (Hq.wide) {
        val bar = remember { Bar() }
        CompositionLocalProvider(LocalBar provides bar) {
            Box(Modifier.fillMaxSize().background(Hq.colors.page)) {
                content()
                TopBar(nav, Modifier.graphicsLayer { translationY = -bar.scrolled().toFloat() }.background(Hq.colors.page))
                val here = when (to) {
                    is Destination.BusinessPeople -> Destination.Users
                    is Destination.Announce -> Destination.Announcements
                    else -> null
                }
                Dock(nav, here, Modifier.align(Alignment.BottomCenter))
            }
        }
        return
    }
    Column(Modifier.fillMaxSize().background(Hq.colors.page).sides()) {
        PhoneBar(title, { nav.close(to) }) {
            if (to == Destination.Alerts) {
                RoundButton(Icons.Settings2, stringResource(R.string.adjust_alerts)) { nav.open(Destination.Settings) }
            }
        }
        content()
    }
}

/**
 * A story or the words of an app: a whole screen on a phone, a panel at the right on a tablet, over
 * the page or [beside] its list.
 */
@Composable
private fun Panel(to: Destination, work: Work, beside: Boolean = false) {
    val wide = Hq.wide
    val shape = RoundedCornerShape(32.dp)
    if (beside) {
        Column(
            Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.End + WindowInsetsSides.Bottom))
                .padding(top = 8.dp, end = 24.dp, bottom = 16.dp).border(1.dp, Hq.colors.line, shape).clip(shape).background(Hq.colors.popover),
        ) { PanelContent(to, work) }
        return
    }
    Box(
        if (wide) Modifier.fillMaxSize().statusBarsPadding().padding(start = 24.dp, top = 8.dp, end = 24.dp, bottom = 24.dp).imePadding() else Modifier.fillMaxSize().background(Hq.colors.page).statusBarsPadding().sides().imePadding(),
        Alignment.TopEnd,
    ) {
        Column(
            if (wide) Modifier.width(PANEL).clip(shape).background(Hq.colors.popover) else Modifier.fillMaxSize(),
        ) { PanelContent(to, work) }
    }
}

@Composable
private fun PanelContent(to: Destination, work: Work) = when (to) {
    is Destination.Story -> StoryPanel(to, work)
    is Destination.EditApp -> AppEditor(to, work)
    is Destination.Person, is Destination.Business -> PeoplePanel(to, work)
    else -> Unit
}

@Composable
private fun TopBar(nav: Nav, modifier: Modifier) {
    val wide = Hq.wide
    Box(modifier.fillMaxWidth().statusBarsPadding().sides(), Alignment.Center) {
        Row(
            (if (wide) Modifier.column().padding(top = 28.dp) else Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(top = 8.dp)).padding(bottom = 4.dp),
            Arrangement.spacedBy(10.dp),
            Alignment.CenterVertically,
        ) {
            Box(Modifier.weight(1f)) { Switcher(nav, Modifier) }
            if (wide && nav.asides.isEmpty() && nav.place == Destination.Overview) PeriodPicker(nav)
            if (wide && nav.asides.isEmpty() && nav.place == Destination.Stories) {
                val web = LocalUriHandler.current
                Pill(stringResource(R.string.open_site), kind = Kind.Quiet, icon = Icons.ArrowUpRight, small = true) { web.openUri(SITE_URL) }
            }
            BellButton(nav)
            val settings = stringResource(R.string.settings)
            BrandMark(44.dp, Modifier.clip(CircleShape).clickable(role = Role.Button) { nav.open(Destination.Settings) }.semantics { contentDescription = settings })
        }
    }
}

/** Filters every screen by app. */
@Composable
private fun Switcher(nav: Nav, modifier: Modifier) {
    val wide = Hq.wide
    val marker = rememberMarker()
    val inset = if (wide) 4.dp else 2.dp
    val name = stringResource(R.string.choose_app)
    Row(
        modifier
            .clip(CircleShape)
            .background(Hq.colors.soft)
            .horizontalScroll(rememberScrollState())
            .then(marker.row(Hq.colors.selected, inset))
            .padding(inset)
            // A narrow marker at the end keeps clear of the round corner.
            .padding(end = if (wide) 0.dp else 5.dp)
            .selectableGroup()
            .semantics { contentDescription = name },
        Arrangement.spacedBy(2.dp),
        Alignment.CenterVertically,
    ) {
        // The place is measured inside the padding, the marker drawn outside of it.
        val offset = with(LocalDensity.current) { inset.toPx() }
        Box(
            Modifier
                .then(marker.item(nav.app == null, offset))
                .clip(CircleShape)
                .selectable(nav.app == null, role = Role.RadioButton) { nav.app = null }
                .heightIn(min = 44.dp)
                .padding(horizontal = if (wide) 18.dp else 12.dp),
            Alignment.Center,
        ) {
            val style = if (wide) (if (nav.app == null) Type.smallStrong else Type.small) else if (nav.app == null) Type.secondStrong else Type.second
            Text(stringResource(R.string.all), style = style, maxLines = 1)
        }
        for (slug in AppSlug.entries) {
            Box(
                Modifier
                    .then(marker.item(nav.app == slug, offset))
                    .clip(CircleShape)
                    .selectable(nav.app == slug, role = Role.RadioButton) { nav.app = slug }
                    .size(if (wide) 52.dp else 34.dp, 44.dp)
                    .semantics { contentDescription = slug.title },
                Alignment.Center,
            ) { AppLogo(slug, if (wide) 30.dp else 24.dp, if (wide) 8.dp else 7.dp) }
        }
    }
}

@Composable
private fun PeriodPicker(nav: Nav) {
    var open by remember { mutableStateOf(false) }
    val name = stringResource(R.string.period)
    Box {
        Row(
            Modifier.clip(CircleShape).clickable(role = Role.DropdownList) { open = true }.background(Hq.colors.soft)
                .heightIn(min = 44.dp).padding(horizontal = 16.dp).semantics { contentDescription = name },
            Arrangement.spacedBy(10.dp),
            Alignment.CenterVertically,
        ) {
            Text(stringResource(R.string.days_count, nav.days), style = Type.smallStrong)
            Icon(Icons.ChevronDown, null, Modifier.size(16.dp))
        }
        DropdownMenu(open, { open = false }, containerColor = Hq.colors.popover, shape = RoundedCornerShape(20.dp)) {
            for (days in PERIODS) {
                DropdownMenuItem(
                    { Text(stringResource(R.string.days_count, days), style = if (days == nav.days) Type.smallStrong else Type.small) },
                    {
                        nav.days = days
                        open = false
                    },
                )
            }
        }
    }
}

/** Opens the screen on a phone and the open alerts right here on a tablet. */
@Composable
private fun BellButton(nav: Nav) {
    val repository = LocalHq.current.repository
    val count by repository.openAlerts.collectAsStateWithLifecycle(0)
    val shown = if (count > 99) "99+" else count.toString()
    val name = if (count > 0) stringResource(R.string.alerts_open, shown) else stringResource(R.string.alerts)
    val wide = Hq.wide
    var open by remember { mutableStateOf(false) }
    Box {
        RoundButton(Icons.Bell, name) { if (wide) open = !open else nav.open(Destination.Alerts) }
        if (count > 0) {
            Box(
                Modifier.align(Alignment.TopEnd).offset(3.dp, (-3).dp).background(Hq.colors.dangerFill, CircleShape)
                    .heightIn(min = 20.dp).widthIn(min = 20.dp).padding(horizontal = 4.dp),
                Alignment.Center,
            ) { CappedText { Text(shown, color = Color.White, style = Type.tiny.copy(fontWeight = Type.strong.fontWeight)) } }
        }
        if (open) {
            val density = LocalDensity.current
            Popup(
                Alignment.TopEnd,
                with(density) { IntOffset(74.dp.roundToPx(), 60.dp.roundToPx()) },
                { open = false },
                PopupProperties(focusable = true),
            ) {
                Box(
                    Modifier.width(400.dp).heightIn(max = LocalWindowInfo.current.containerDpSize.height - 120.dp)
                        .border(1.dp, Hq.colors.line, RoundedCornerShape(28.dp))
                        .background(Hq.colors.popover, RoundedCornerShape(28.dp)).padding(20.dp),
                ) { AlertsPopover { open = false } }
            }
        }
    }
}

/** Beside a fixed shape words may grow only so far; their full size stands on the screen itself. */
@Composable
private fun CappedText(content: @Composable () -> Unit) {
    val density = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(1.3f)), content = content)
}

private class Place(val to: Destination, val name: Int, val icon: ImageVector)

private val DOCK = listOf(
    Place(Destination.Overview, R.string.place_activity, Icons.Activity),
    Place(Destination.Users, R.string.place_users, Icons.Users),
    Place(Destination.Announcements, R.string.place_announcements, Icons.Megaphone),
    Place(Destination.History, R.string.place_history, Icons.History),
    Place(Destination.Stories, R.string.place_site, Icons.Globe),
)

@Composable
private fun Dock(nav: Nav, here: Destination?, modifier: Modifier) {
    val c = Hq.colors
    val marker = rememberMarker()
    // On a narrow phone the longest name needs the room between the icons.
    val narrow = LocalWindowInfo.current.containerDpSize.width < 384.dp
    val item = if (narrow) 40.dp else 44.dp
    val menu = stringResource(R.string.main_menu)
    val edge = with(LocalDensity.current) { 9.dp.toPx() }
    CappedText {
        Row(
            modifier
                .dockPadding()
                .then(if (here == null) Modifier.width(300.dp) else Modifier)
                .background(c.dock, CircleShape)
                .then(if (here == null) Modifier else marker.row(c.dockMarker, 9.dp))
                .padding(9.dp)
                .selectableGroup()
                .semantics { contentDescription = menu },
            if (here == null) Arrangement.SpaceBetween else Arrangement.spacedBy(if (narrow) 2.dp else 4.5.dp),
            Alignment.CenterVertically,
        ) {
            for (place in DOCK) {
                val chosen = place.to == here
                val name = stringResource(place.name)
                Row(
                    Modifier
                        .then(marker.item(chosen, edge))
                        .clip(CircleShape)
                        .selectable(chosen, role = Role.Tab) { nav.go(place.to) }
                        .height(44.dp)
                        .then(if (chosen) Modifier.padding(horizontal = if (narrow) 10.dp else 14.dp) else Modifier.width(item))
                        .semantics { contentDescription = name },
                    Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                    Alignment.CenterVertically,
                ) {
                    Icon(place.icon, null, Modifier.size(if (chosen) 18.dp else 20.dp), if (chosen) c.brandInk else Color.White)
                    AnimatedVisibility(chosen, enter = fadeIn(tween(120)), exit = fadeOut(tween(0))) {
                        Text(name, color = c.brandInk, style = Type.secondStrong, maxLines = 1, softWrap = false)
                    }
                }
            }
        }
    }
}
