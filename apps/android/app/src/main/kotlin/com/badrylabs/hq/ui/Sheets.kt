package com.badrylabs.hq.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ModalBottomSheetProperties
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.badrylabs.hq.R
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val Scrim = Color(0x800C0D0E)

/**
 * A title, a sentence and what can be done: from the bottom on a phone, in the middle on a tablet.
 * [locked] leaves the buttons as the only way out. The content closes it with the function it gets.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Sheet(
    title: String,
    text: String?,
    onClose: () -> Unit,
    locked: Boolean = false,
    content: @Composable ColumnScope.(close: () -> Unit) -> Unit,
) {
    val c = Hq.colors
    if (Hq.wide) {
        Dialog(
            { if (!locked) onClose() },
            DialogProperties(dismissOnBackPress = !locked, dismissOnClickOutside = !locked, usePlatformDefaultWidth = false),
        ) {
            Column(
                Modifier.padding(24.dp).imePadding().widthIn(max = 480.dp).fillMaxWidth()
                    .background(c.popover, RoundedCornerShape(32.dp))
                    .verticalScroll(rememberScrollState()).padding(32.dp),
                Arrangement.spacedBy(24.dp),
            ) { SheetContent(title, text) { content(onClose) } }
        }
        return
    }
    val stays by rememberUpdatedState(locked)
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true) { it != SheetValue.Hidden || !stays }
    val scope = rememberCoroutineScope()
    ModalBottomSheet(
        onDismissRequest = onClose,
        sheetState = state,
        shape = RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp),
        containerColor = c.popover,
        contentColor = c.ink,
        scrimColor = Scrim,
        dragHandle = { Box(Modifier.padding(top = 10.dp, bottom = 20.dp).size(40.dp, 4.dp).background(c.neutral, CircleShape)) },
        properties = ModalBottomSheetProperties(shouldDismissOnBackPress = !locked),
    ) {
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp)
                .navigationBarsPadding().imePadding(),
            Arrangement.spacedBy(24.dp),
        ) {
            SheetContent(title, text) {
                content {
                    scope.launch { state.hide() }.invokeOnCompletion { onClose() }
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.SheetContent(title: String, text: String?, content: @Composable ColumnScope.() -> Unit) {
    Column {
        Text(title, Modifier.semantics { heading() }, style = Type.sheet)
        if (text != null) Text(text, Modifier.padding(top = 8.dp), Hq.colors.inkSecond, style = Type.body)
    }
    content()
}

/** The way back beside the way on; below each other when the words no longer fit. */
@Composable
fun SheetButtons(quiet: String?, onQuiet: () -> Unit, busy: Boolean = false, main: (@Composable (Modifier) -> Unit)? = null) {
    if (largeText) {
        Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
            main?.invoke(Modifier.fillMaxWidth())
            if (quiet != null) Pill(quiet, Modifier.fillMaxWidth(), Kind.Quiet, enabled = !busy, onClick = onQuiet)
        }
        return
    }
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
        if (quiet != null) Pill(quiet, if (main == null) Modifier.weight(1f) else Modifier, Kind.Quiet, enabled = !busy, onClick = onQuiet)
        main?.invoke(Modifier.weight(1f))
    }
}

/** A question with its two answers. */
@Composable
fun Question(
    title: String,
    text: String?,
    go: String,
    onGo: () -> Unit,
    onStay: () -> Unit,
    stay: String = stringResource(R.string.cancel),
    /** What the button says while it runs; it is locked then. */
    busy: String? = null,
    danger: Boolean = false,
    problem: String? = null,
    content: (@Composable ColumnScope.() -> Unit)? = null,
) = Sheet(title, text, onStay, locked = busy != null) { close ->
    if (content != null) Column { content() }
    Problem(problem)
    SheetButtons(stay, close, busy != null) {
        Pill(busy ?: go, it, if (danger) Kind.Danger else Kind.Main, busy = busy != null, onClick = onGo)
    }
}

/** What just happened, and perhaps the way back. */
class Notice(
    val text: String,
    /** Something went wrong: it stays until it is closed. */
    val failed: Boolean = false,
    val undo: (() -> Unit)? = null,
)

/** One line above the dock. */
@Composable
fun Toast(notice: Notice, onClose: () -> Unit, modifier: Modifier = Modifier) {
    val close by rememberUpdatedState(onClose)
    val time = androidx.compose.ui.platform.LocalAccessibilityManager.current
        ?.calculateRecommendedTimeoutMillis(8_000, containsText = true, containsControls = notice.undo != null) ?: 8_000
    LaunchedEffect(notice) {
        if (notice.failed) return@LaunchedEffect
        delay(time)
        close()
    }
    Row(
        modifier
            .padding(horizontal = 16.dp)
            .background(Hq.colors.dock, RoundedCornerShape(27.dp))
            .heightIn(min = 54.dp)
            .padding(start = 22.dp, end = 6.dp, top = 4.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            notice.text,
            Modifier.weight(1f, fill = false).padding(end = 8.dp).semantics { liveRegion = LiveRegionMode.Polite },
            Color.White,
            style = Type.body,
        )
        if (notice.undo != null) {
            Box(
                Modifier.clip(CircleShape).clickable(role = Role.Button) {
                    notice.undo.invoke()
                    onClose()
                }.heightIn(min = 48.dp).padding(horizontal = 12.dp),
                Alignment.Center,
            ) { Text(stringResource(R.string.undo), color = Color.White, style = Type.strong) }
        }
        RoundButton(Icons.X, stringResource(R.string.close), back = Color.Transparent, front = Color.White, onClick = onClose)
    }
}
