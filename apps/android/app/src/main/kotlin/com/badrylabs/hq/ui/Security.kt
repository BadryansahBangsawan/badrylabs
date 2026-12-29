package com.badrylabs.hq.ui

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.PersistableBundle
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AuthenticatorStart
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.PasswordChange
import com.badrylabs.hq.api.PasswordCheck
import com.badrylabs.hq.api.Settings
import com.badrylabs.hq.api.SignedInDevice
import com.badrylabs.hq.api.SignedInDevices
import com.badrylabs.hq.data.Screens

/** As the sign-in of the server asks for. */
private const val PASSWORD_MIN = 12

private enum class Part { Password, Authenticator, Codes, Devices }

/** `null`: an older server that does not say how things stand; what can be done stays the same. */
@Composable
fun SecuritySection(status: Settings.Security?, work: Work) {
    var open by rememberSaveable { mutableStateOf<Part?>(null) }
    var changed by rememberSaveable { mutableStateOf(false) }
    val renewal by work.renewal.collectAsStateWithLifecycle()
    val rows = listOf(
        Triple(Part.Password, Icons.Lock, R.string.change_password) to if (changed) stringResource(R.string.just_changed) else null,
        Triple(Part.Authenticator, Icons.Smartphone, R.string.authenticator) to
            status?.let { stringResource(if (it.totpEnabled) R.string.active else R.string.inactive) },
        Triple(Part.Codes, Icons.LifeBuoy, R.string.recovery_title) to
            status?.let { stringResource(R.string.codes_left, LocalSay.current.count(it.recoveryCodesLeft)) },
        Triple(Part.Devices, Icons.MonitorSmartphone, R.string.signed_in_devices) to
            status?.let { LocalSay.current.count(it.devices) },
    )
    Section(stringResource(R.string.security)) {
        rows.forEachIndexed { i, (row, note) ->
            ListRow(i == 0, height = 67.dp, onClick = { open = row.first }) {
                RowIcon(row.second)
                RowText(stringResource(row.third), note)
                Chevron()
            }
        }
    }
    val close = { open = null }
    // What must be saved now comes before whatever was open.
    when (val made = renewal) {
        is Work.Renewal.Codes -> return CodesSheet(made.codes) {
            work.renewal.value = null
            close()
        }
        is Work.Renewal.Key -> return KeySheet(made.totpUri, work) {
            work.renewal.value = null
            close()
        }
        null -> Unit
    }
    when (open) {
        Part.Password -> PasswordSheet(work, close) { changed = true }
        Part.Authenticator -> AuthenticatorSheet(work, close)
        Part.Codes -> NewCodesSheet(work, close)
        Part.Devices -> DevicesSheet(work, close)
        null -> Unit
    }
}

@Composable
private fun shortCode(code: String): String? =
    if (code.length < CODE_LENGTH) stringResource(R.string.code_short) else null

@Composable
private fun PasswordSheet(work: Work, onClose: () -> Unit, onDone: () -> Unit) {
    val api = LocalHq.current.api
    val attempt = rememberAttempt(work)
    // Passwords are not written into the saved state of the screen.
    var current by remember { mutableStateOf("") }
    var next by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var checked by remember { mutableStateOf(false) }
    Sheet(stringResource(R.string.change_password), stringResource(R.string.change_password_text), onClose, locked = attempt.busy) { close ->
        fun submit() {
            checked = true
            if (current.isEmpty() || next.length < PASSWORD_MIN || code.length < CODE_LENGTH) return
            attempt.run {
                api.changePassword(PasswordChange(current, next, code))
                work.security { it.copy(devices = 1) }
                onDone()
                close()
            }
        }
        PasswordField(
            stringResource(R.string.current_password), current,
            {
                current = it
                attempt.forget()
            },
            if (checked && current.isEmpty()) stringResource(R.string.password_missing) else refusalOf(attempt.error, "currentPassword"),
        )
        PasswordField(
            stringResource(R.string.new_password, PASSWORD_MIN), next,
            {
                next = it
                attempt.forget()
            },
            if (checked && next.length < PASSWORD_MIN) stringResource(R.string.password_short, PASSWORD_MIN) else refusalOf(attempt.error, "newPassword"),
            new = true,
        )
        CodeField(
            code,
            {
                code = it
                attempt.forget()
            },
            (if (checked) shortCode(code) else null) ?: refusalOf(attempt.error, "totp"),
            label = stringResource(R.string.code_title),
            onDone = ::submit,
        )
        Problem(otherProblem(attempt.error, "currentPassword", "newPassword", "totp"))
        SheetButtons(stringResource(R.string.cancel), close, attempt.busy) {
            Pill(stringResource(if (attempt.busy) R.string.changing else R.string.change_password), it, busy = attempt.busy, onClick = ::submit)
        }
    }
}

/** The password and a code once more, before something that locks the old way in. */
@Composable
private fun ColumnScope.CheckStep(
    action: Int,
    attempt: Attempt,
    /** Takes a recovery code too, for an owner whose other phone is gone. */
    lostPhone: Boolean = false,
    onClose: () -> Unit,
    onSubmit: (password: String, code: String, recovery: Boolean) -> Unit,
) {
    var password by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var recovery by remember { mutableStateOf(false) }
    var checked by remember { mutableStateOf(false) }

    fun submit() {
        checked = true
        if (password.isEmpty() || if (recovery) code.isBlank() else code.length < CODE_LENGTH) return
        onSubmit(password, code.trim(), recovery)
    }
    fun type(value: String) {
        code = value
        attempt.forget()
    }
    PasswordField(
        stringResource(R.string.password), password,
        {
            password = it
            attempt.forget()
        },
        if (checked && password.isEmpty()) stringResource(R.string.password_missing) else refusalOf(attempt.error, "password"),
    )
    Column {
        if (recovery) {
            Field(
                stringResource(R.string.recovery_label), code, ::type,
                problem = if (checked && code.isBlank()) stringResource(R.string.code_missing) else refusalOf(attempt.error, "recoveryCode"),
                action = ImeAction.Done,
                onAction = ::submit,
            )
        } else {
            CodeField(
                code, ::type,
                (if (checked) shortCode(code) else null) ?: refusalOf(attempt.error, "totp"),
                label = stringResource(R.string.code_title),
                onDone = ::submit,
            )
        }
        if (lostPhone) {
            Box(
                Modifier.padding(top = 8.dp).clip(CircleShape).clickable(role = Role.Button) {
                    recovery = !recovery
                    checked = false
                    type("")
                }.heightIn(min = 48.dp),
                Alignment.CenterStart,
            ) {
                Text(
                    stringResource(if (recovery) R.string.use_authenticator else R.string.lost_phone),
                    style = Type.smallStrong,
                    textDecoration = TextDecoration.Underline,
                )
            }
        }
    }
    Problem(otherProblem(attempt.error, "password", "totp", "recoveryCode"))
    SheetButtons(stringResource(R.string.cancel), onClose, attempt.busy) {
        Pill(stringResource(if (attempt.busy) R.string.checking else action), it, busy = attempt.busy, onClick = ::submit)
    }
}

@Composable
private fun AuthenticatorSheet(work: Work, onClose: () -> Unit) {
    val api = LocalHq.current.api
    val attempt = rememberAttempt(work)
    Sheet(stringResource(R.string.renew_authenticator), stringResource(R.string.renew_authenticator_text), onClose, locked = attempt.busy) { close ->
        CheckStep(R.string.next, attempt, lostPhone = true, onClose = close) { password, code, recovery ->
            attempt.run {
                val made = api.startAuthenticator(
                    AuthenticatorStart(password, totp = code.takeUnless { recovery }, recoveryCode = code.takeIf { recovery }),
                )
                // The code opened the way, and is gone whatever happens next.
                if (recovery) work.security { it.copy(recoveryCodesLeft = it.recoveryCodesLeft - 1) }
                work.renewal.value = Work.Renewal.Key(made.totpUri)
            }
        }
    }
}

/** The new key. The authenticator is on this phone, so a picture to scan would not help. */
@Composable
private fun KeySheet(totpUri: String, work: Work, onClose: () -> Unit) {
    val api = LocalHq.current.api
    val context = LocalContext.current
    val attempt = rememberAttempt(work)
    val key = remember(totpUri) { keyOf(totpUri) }
    var code by remember { mutableStateOf("") }
    var checked by remember { mutableStateOf(false) }
    var noApp by remember { mutableStateOf(false) }
    Sheet(stringResource(R.string.new_key), stringResource(R.string.new_key_text), onClose, locked = attempt.busy) { close ->
        fun submit() {
            checked = true
            if (code.length < CODE_LENGTH) return
            attempt.run {
                try {
                    val codes = api.confirmAuthenticator(code).recoveryCodes
                    work.security { it.copy(totpEnabled = true, recoveryCodesLeft = codes.size.toLong()) }
                    work.renewal.value = Work.Renewal.Codes(codes)
                } catch (e: HqException.Refused) {
                    // The key on screen is worth nothing any more: from the start, with a new one.
                    if (e.status == 409) work.renewal.value = null
                    throw e
                }
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(Modifier.fillMaxWidth().background(Hq.colors.soft, RoundedCornerShape(20.dp)).padding(18.dp), Alignment.Center) {
                Text(key.chunked(4).joinToString(" "), style = Type.strong, textAlign = TextAlign.Center)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Pill(stringResource(R.string.open_authenticator), Modifier.weight(1f, fill = false), Kind.Quiet, Icons.Smartphone, small = true) {
                    noApp = try {
                        context.startActivity(Intent(Intent.ACTION_VIEW, totpUri.toUri()))
                        false
                    } catch (_: ActivityNotFoundException) {
                        true
                    }
                }
                CopyPill(key, stringResource(R.string.copy_key))
            }
            Problem(if (noApp) stringResource(R.string.no_authenticator) else null)
        }
        CodeField(
            code,
            {
                code = it
                attempt.forget()
            },
            (if (checked) shortCode(code) else null) ?: refusalOf(attempt.error, "totp"),
            label = stringResource(R.string.code_title),
            onDone = ::submit,
        )
        Problem(otherProblem(attempt.error, "totp"))
        SheetButtons(stringResource(R.string.cancel), close, attempt.busy) {
            Pill(stringResource(if (attempt.busy) R.string.checking else R.string.use_new), it, busy = attempt.busy, onClick = ::submit)
        }
    }
}

@Composable
private fun NewCodesSheet(work: Work, onClose: () -> Unit) {
    val api = LocalHq.current.api
    val attempt = rememberAttempt(work)
    Sheet(stringResource(R.string.new_codes), stringResource(R.string.new_codes_text), onClose, locked = attempt.busy) { close ->
        CheckStep(R.string.create_codes, attempt, onClose = close) { password, code, _ ->
            attempt.run {
                val codes = api.createRecoveryCodes(PasswordCheck(password, code)).recoveryCodes
                work.security { it.copy(recoveryCodesLeft = codes.size.toLong()) }
                work.renewal.value = Work.Renewal.Codes(codes)
            }
        }
    }
}

/** Locked: once it is closed the codes are gone, so only the button that says so closes it. */
@Composable
private fun CodesSheet(codes: List<String>, onClose: () -> Unit) = Sheet(
    stringResource(R.string.save_codes), stringResource(R.string.save_codes_text), onClose, locked = true,
) { close ->
    Column(
        Modifier.fillMaxWidth().background(Hq.colors.soft, RoundedCornerShape(20.dp)).padding(20.dp),
        Arrangement.spacedBy(12.dp),
    ) {
        for (pair in codes.chunked(if (largeText) 1 else 2)) {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                for (code in pair) Text(code, Modifier.weight(1f), style = Type.strong, textAlign = TextAlign.Center)
            }
        }
    }
    CopyPill(codes.joinToString("\n"), stringResource(R.string.copy_codes), Modifier.align(Alignment.CenterHorizontally))
    Pill(stringResource(R.string.codes_saved), Modifier.fillMaxWidth(), onClick = close)
}

@Composable
private fun CopyPill(text: String, name: String, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    var copied by remember(text) { mutableStateOf(false) }
    Pill(if (copied) stringResource(R.string.copied) else name, modifier, Kind.Quiet, if (copied) Icons.Check else Icons.Copy, small = true) {
        copySecret(context, name, text)
        copied = true
    }
}

/** Marked, so the phone does not show it in the preview of the clipboard. */
private fun copySecret(context: Context, name: String, text: String) {
    val clip = ClipData.newPlainText(name, text)
    clip.description.extras = PersistableBundle().apply {
        // The constant is from Android 13; older phones ignore the name.
        putBoolean(if (android.os.Build.VERSION.SDK_INT >= 33) ClipDescription.EXTRA_IS_SENSITIVE else "android.content.extra.IS_SENSITIVE", true)
    }
    context.getSystemService(ClipboardManager::class.java).setPrimaryClip(clip)
}

@Composable
private fun nameOf(device: SignedInDevice): String {
    val agent = device.userAgent
    if (agent.isNullOrBlank()) return stringResource(R.string.unknown_device)
    val name = DeviceName.of(agent)
    return when {
        name.app -> stringResource(R.string.android_app)
        name.browser != null && name.system != null -> stringResource(R.string.browser_on, name.browser, name.system)
        else -> name.browser ?: name.system ?: agent.take(60)
    }
}

@Composable
private fun DevicesSheet(work: Work, onClose: () -> Unit) {
    val hq = LocalHq.current
    val say = LocalSay.current
    val screen = live(hq.repository, Screens.devices)
    val (stored, refreshing, error) = screen.now()
    val attempt = rememberAttempt(work)
    /** The device that is about to be signed out; `""` stands for all of them. */
    var asked by rememberSaveable { mutableStateOf<String?>(null) }
    val items = stored?.value?.items.orEmpty()

    val all = asked == ""
    val target = items.find { it.id == asked }
    if (all || target != null) {
        Question(
            title = if (target == null) stringResource(R.string.remove_all_question) else stringResource(R.string.remove_question, nameOf(target)),
            text = stringResource(if (all) R.string.remove_all_text else R.string.remove_text),
            go = stringResource(if (all) R.string.remove_all else R.string.remove_device),
            onGo = {
                attempt.run {
                    if (target == null) {
                        work.leaveEverywhere()
                    } else {
                        hq.api.signOutSession(target.id)
                        val left = items.filter { it.id != target.id }
                        hq.repository.put(Screens.devices, SignedInDevices(left))
                        work.security { it.copy(devices = left.size.toLong()) }
                        asked = null
                    }
                }
            },
            onStay = {
                attempt.forget()
                asked = null
            },
            busy = if (attempt.busy) stringResource(R.string.removing) else null,
            danger = true,
            problem = attempt.error?.let { whyNotDone(it) },
        )
        return
    }
    Sheet(stringResource(R.string.signed_in_devices), stringResource(R.string.devices_text), onClose) { close ->
        when {
            stored != null -> Column {
                val now = serverNow(stored.at, stored.at, 30_000)
                items.forEachIndexed { i, device ->
                    val name = nameOf(device)
                    ListRow(i == 0, height = 67.dp) {
                        val isPhone = device.userAgent?.let { DeviceName.of(it).isPhone } == true
                        RowIcon(if (isPhone) Icons.Smartphone else Icons.Monitor)
                        RowText(
                            name,
                            if (device.current) stringResource(R.string.this_device) else stringResource(R.string.last_active, say.ago(device.lastSeenAt, now).lowerFirst()),
                        )
                        if (!device.current) {
                            val remove = stringResource(R.string.remove_named, name)
                            Pill(stringResource(R.string.remove), Modifier.semantics { contentDescription = remove }, Kind.Quiet, small = true) { asked = device.id }
                        }
                    }
                }
            }
            refreshing || error == null -> Column { BoneRows() }
            else -> Problem(whyNothingCame(error))
        }
        SheetButtons(stringResource(R.string.close), close) {
            if (stored != null) {
                Pill(stringResource(R.string.remove_all), it, Kind.Danger) { asked = "" }
            } else {
                Pill(stringResource(R.string.retry), it, busy = refreshing, onClick = screen::again)
            }
        }
    }
}
