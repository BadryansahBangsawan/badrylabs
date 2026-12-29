package com.badrylabs.hq.ui

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.HqApp
import com.badrylabs.hq.R

const val SITE_URL = "https://badrylabs.com"

val LocalHq = staticCompositionLocalOf<HqApp> { error("no app") }
val LocalNav = staticCompositionLocalOf<Nav> { error("no navigation") }

/** How far the page under the bar has scrolled, so the bar leaves with it and is still one bar. */
@Stable
class Bar {
    var scrolled: () -> Int by mutableStateOf({ 0 })
}

val LocalBar = staticCompositionLocalOf<Bar?> { null }

@Composable
fun FollowScroll(scrolled: () -> Int) {
    val bar = LocalBar.current ?: return
    DisposableEffect(bar, scrolled) {
        bar.scrolled = scrolled
        onDispose { }
    }
}

/** Room beside a camera cut-out in landscape. */
@Composable
fun Modifier.sides() = windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))

/** The scrolling part of a screen, with room for the bar above it and the dock below it. */
@Composable
fun Page(
    pull: Pull,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    ballFromTop: Boolean = false,
    state: ScrollState = rememberScrollState(),
    content: @Composable () -> Unit,
) {
    FollowScroll(remember(state) { { state.value } })
    Refreshable(pull, refreshing, onRefresh, ballFromTop) {
        Column(Modifier.fillMaxSize().verticalScroll(state), horizontalAlignment = Alignment.CenterHorizontally) {
            BarRoom()
            content()
            DockRoom()
        }
    }
}

/** The height of the bar; an aside on a phone has its own. */
@Composable
fun BarRoom() {
    if (LocalBar.current == null) return
    Spacer(Modifier.statusBarsPadding().height(if (Hq.wide) 80.dp else 64.dp))
}

@Composable
fun DockRoom() = Spacer(Modifier.windowInsetsPadding(WindowInsets.navigationBars).height(if (LocalBar.current == null) 40.dp else 128.dp))

@Composable
fun PageTitle(text: String) {
    if (!Hq.wide) return
    Text(text, Modifier.column().padding(top = 32.dp).semantics { heading() }, style = Type.title)
}

@Composable
fun PhoneBar(title: String, onBack: () -> Unit, end: @Composable () -> Unit = {}) {
    Row(
        Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp).padding(top = 8.dp, bottom = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RoundButton(Icons.ArrowLeft, stringResource(R.string.back), onClick = onBack)
        Text(
            title,
            Modifier.weight(1f).padding(horizontal = 8.dp).semantics { heading() },
            style = Type.base,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Box(Modifier.size(44.dp)) { end() }
    }
}
