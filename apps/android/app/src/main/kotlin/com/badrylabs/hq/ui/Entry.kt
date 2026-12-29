package com.badrylabs.hq.ui

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalAutofillManager
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewModelScope
import com.badrylabs.hq.R
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.auth.SignIn
import com.badrylabs.hq.lock.Biometrics
import kotlinx.coroutines.Job
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/** The two steps of the sign-in. It outlives a turn of the phone, and nothing of it is saved. */
class Entry(private val signIn: SignIn) : ViewModel() {
    val attempt = Attempt { block -> viewModelScope.launch { block() } }
    var step by mutableStateOf<SignIn.CodeStep?>(null)
        private set
    var tooLate by mutableStateOf(false)
        private set

    fun password(email: String, password: String) = attempt.run {
        tooLate = false
        step = signIn.password(email, password)
    }

    fun code(code: String, recovery: Boolean, onDone: () -> Unit) {
        val current = step ?: return
        attempt.run {
            try {
                if (recovery) signIn.recoveryCode(current, code) else signIn.code(current, code)
                step = null
                onDone()
            } catch (e: HqException.Refused) {
                if (e.status != 401 || e.field != null) throw e
                // The ten minutes of the password are over.
                back()
                tooLate = true
            }
        }
    }

    fun back() {
        step = null
    }
}

/** `masuk`, then `kode-masuk`. */
@Composable
fun EntryScreen(entry: Entry, note: Int?, onCancel: (() -> Unit)? = null, onDone: () -> Unit) {
    BackHandler(entry.step != null || onCancel != null) {
        if (entry.attempt.busy) return@BackHandler
        entry.attempt.forget()
        if (entry.step != null) entry.back() else onCancel?.invoke()
    }
    if (entry.step == null) PasswordStep(entry, note) else CodeStep(entry, onDone)
}

private val EMAIL = Regex("""\S+@\S+\.\S+""")

@Composable
private fun PasswordStep(entry: Entry, note: Int?) = EntryFrame("badry.labs") {
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var checked by rememberSaveable { mutableStateOf(false) }
    val attempt = entry.attempt
    val error = attempt.error
    val autofill = LocalAutofillManager.current
    // 401 names the password, or nothing: either way one of the two is wrong.
    val wrong = error is HqException.Refused && error.status == 401

    fun submit() {
        checked = true
        if (!EMAIL.matches(email.trim()) || password.isEmpty()) return
        // The password manager is offered both now; after the code the fields are gone.
        autofill?.commit()
        entry.password(email.trim(), password)
    }
    val said = if (entry.tooLate) R.string.code_too_late else note
    if (said != null) {
        Text(stringResource(said), Modifier.semantics { liveRegion = LiveRegionMode.Polite }, Hq.colors.inkSecond, style = Type.body)
    }
    Field(
        stringResource(R.string.email), email,
        {
            email = it
            attempt.forget()
        },
        problem = when {
            !checked -> null
            email.isBlank() -> stringResource(R.string.email_missing)
            !EMAIL.matches(email.trim()) -> stringResource(R.string.email_incomplete)
            else -> null
        },
        hint = stringResource(R.string.email_hint),
        content = ContentType.Username + ContentType.EmailAddress,
        keyboard = KeyboardType.Email,
    )
    PasswordField(
        stringResource(R.string.password), password,
        {
            password = it
            attempt.forget()
        },
        when {
            checked && password.isEmpty() -> stringResource(R.string.password_missing)
            wrong -> stringResource(R.string.wrong_password)
            else -> null
        },
        action = ImeAction.Go,
        onAction = ::submit,
    )
    if (error != null && !wrong) Problem(whyNotDone(error))
    Pill(stringResource(if (attempt.busy) R.string.signing_in else R.string.sign_in), Modifier.fillMaxWidth(), busy = attempt.busy, onClick = ::submit)
}

@Composable
private fun CodeStep(entry: Entry, onDone: () -> Unit) {
    var recovery by rememberSaveable { mutableStateOf(false) }
    // Each way starts with an empty field and no error.
    var code by remember(recovery) { mutableStateOf("") }
    var checked by remember(recovery) { mutableStateOf(false) }
    val attempt = entry.attempt
    val error = attempt.error
    val wrong = error is HqException.Refused && error.status == 401
    val focus = remember { FocusRequester() }
    LaunchedEffect(recovery) { focus.requestFocus() }

    fun submit() {
        checked = true
        if (if (recovery) code.isBlank() else code.length < CODE_LENGTH) return
        entry.code(code.trim(), recovery, onDone)
    }
    fun type(value: String) {
        code = value
        checked = false
        attempt.forget()
    }
    EntryFrame(stringResource(if (recovery) R.string.recovery_title else R.string.code_title)) {
        val missing = if (checked && code.isBlank()) stringResource(R.string.code_missing) else null
        if (recovery) {
            Field(
                stringResource(R.string.recovery_label), code, ::type,
                Modifier.focusRequester(focus),
                problem = missing ?: if (wrong) stringResource(R.string.recovery_wrong) else null,
                action = ImeAction.Go,
                onAction = ::submit,
            )
        } else {
            CodeField(
                code, ::type,
                when {
                    missing != null -> missing
                    checked && code.length < CODE_LENGTH -> stringResource(R.string.code_short)
                    wrong -> stringResource(R.string.code_wrong)
                    else -> null
                },
                Modifier.focusRequester(focus),
                onDone = ::submit,
            )
        }
        if (error != null && !wrong) Problem(whyNotDone(error))
        Pill(stringResource(if (attempt.busy) R.string.checking else R.string.next), Modifier.fillMaxWidth(), busy = attempt.busy, onClick = ::submit)
        Box(
            Modifier.align(Alignment.CenterHorizontally).clip(CircleShape)
                .clickable(enabled = !attempt.busy, role = Role.Button) {
                    recovery = !recovery
                    attempt.forget()
                }
                .heightIn(min = 48.dp).padding(horizontal = 12.dp),
            Alignment.Center,
        ) { Text(stringResource(if (recovery) R.string.use_authenticator else R.string.use_recovery), style = Type.strong) }
    }
}

/** The line under both screens: drawn, not data. Heights on the 290 high canvas of the design. */
private val HEIGHTS = floatArrayOf(
    149.9f, 133.4f, 125.2f, 116.9f, 125.2f, 174.6f, 240.5f, 125.2f, 108.7f, 158.1f, 100.4f, 92.2f, 166.4f, 232.3f, 108.7f,
    83.9f, 75.7f, 92.2f, 83.9f, 149.9f, 224.1f, 92.2f, 67.5f, 75.7f, 59.2f, 92.2f, 174.6f, 215.8f, 51f, 34.5f,
)

@Composable
private fun EntryFrame(title: String, content: @Composable ColumnScope.() -> Unit) {
    val c = Hq.colors
    val wide = Hq.wide
    val height = LocalWindowInfo.current.containerDpSize.height
    val line = Modifier.fillMaxWidth().height(if (wide) 290.dp else 184.dp).drawWithCache {
        val step = size.width / (HEIGHTS.size - 1)
        fun y(i: Int) = HEIGHTS[i] / 290f * size.height
        val curve = Path().apply {
            moveTo(0f, y(0))
            for (i in 1 until HEIGHTS.size) cubicTo((i - 0.5f) * step, y(i - 1), (i - 0.5f) * step, y(i), i * step, y(i))
        }
        val area = Path().apply {
            addPath(curve)
            lineTo(size.width, size.height)
            lineTo(0f, size.height)
            close()
        }
        val stroke = Stroke((if (wide) 3.5.dp else 3.dp).toPx())
        onDrawBehind {
            drawPath(area, c.chartArea)
            drawPath(curve, c.ink, style = stroke)
        }
    }
    Box(Modifier.fillMaxSize().background(c.page)) {
        // Behind the keyboard and, on a phone on its side, out of the way of the fields.
        if (height >= 600.dp) Box(line.align(Alignment.BottomCenter))
        Column(
            Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(Modifier.padding(top = (height * 0.119f).coerceIn(32.dp, 100.dp), bottom = 40.dp).widthIn(max = 380.dp).fillMaxWidth(), Arrangement.spacedBy(20.dp)) {
                Text(title, Modifier.semantics { heading() }, style = Type.heading)
                content()
            }
        }
    }
}

/** `Halo, Badry`: nothing of the dashboard is composed behind it. */
@Composable
fun LockScreen(onCode: () -> Unit) {
    val hq = LocalHq.current
    val activity = LocalActivity.current ?: return
    val scope = rememberCoroutineScope()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val seen by lifecycle.currentStateFlow.collectAsStateWithLifecycle()
    val available = remember(seen) { hq.biometrics.available() }
    var asking by remember { mutableStateOf<Job?>(null) }
    var failed by rememberSaveable { mutableStateOf(false) }

    fun ask() {
        if (asking?.isActive == true) return
        failed = false
        asking = scope.launch {
            when (hq.biometrics.ask(activity)) {
                Biometrics.Outcome.Opened -> hq.lock.open()
                Biometrics.Outcome.Failed -> failed = true
                Biometrics.Outcome.UseCode -> onCode()
                Biometrics.Outcome.Cancelled -> Unit
            }
        }
    }
    // Asked by itself every time the owner comes to it. Leaving ends the question, so that coming back asks anew.
    LaunchedEffect(lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            lifecycle.currentStateFlow.first { it.isAtLeast(Lifecycle.State.RESUMED) }
            if (!hq.biometrics.available()) return@repeatOnLifecycle
            ask()
            try {
                awaitCancellation()
            } finally {
                asking?.cancel()
            }
        }
    }
    Box(Modifier.fillMaxSize().background(Hq.colors.page).safeDrawingPadding(), Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 420.dp).fillMaxSize().verticalScroll(rememberScrollState(), reverseScrolling = false), horizontalAlignment = Alignment.CenterHorizontally) {
            val height = LocalWindowInfo.current.containerDpSize.height
            Spacer(Modifier.height(if (height < 480.dp) 8.dp else (height * 0.24f).coerceIn(24.dp, 220.dp)))
            BrandMark(if (height < 480.dp) 88.dp else 120.dp, tile = true)
            Text(stringResource(R.string.hello), Modifier.padding(top = 26.dp, start = 20.dp, end = 20.dp).semantics { heading() }, style = Type.heading, textAlign = TextAlign.Center)
            Spacer(Modifier.height((height - 683.dp).coerceIn(24.dp, 260.dp)))
            Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(bottom = 24.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                Problem(
                    when {
                        !available -> stringResource(R.string.unlock_gone)
                        failed -> stringResource(R.string.unlock_failed)
                        else -> null
                    },
                )
                if (available) {
                    Pill(stringResource(if (hq.biometrics.byFace()) R.string.unlock_face else R.string.unlock), Modifier.fillMaxWidth(), icon = Icons.Fingerprint, onClick = ::ask)
                }
                Pill(stringResource(R.string.use_authenticator), Modifier.fillMaxWidth(), if (available) Kind.Quiet else Kind.Main, onClick = onCode)
            }
        }
    }
}

/** hq no longer serves this version, so there is nothing else to do here. */
@Composable
fun MustUpdate(onUpdate: () -> Unit) = Column(
    Modifier.fillMaxSize().background(Hq.colors.page).safeDrawingPadding().verticalScroll(rememberScrollState()),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    Message(stringResource(R.string.must_update), stringResource(R.string.must_update_text), { BrandMark(72.dp, tile = true) }) {
        Pill(stringResource(R.string.update), icon = Icons.Download, onClick = onUpdate)
    }
}
