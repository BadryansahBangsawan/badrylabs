package com.badrylabs.hq.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TimeInput
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.badrylabs.hq.BuildConfig
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppCheck
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.Notifications
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.api.Settings
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.lock.Biometrics
import kotlinx.coroutines.launch

/** `pengaturan` */
@Composable
fun SettingsPage(work: Work) {
    val screen = live(LocalHq.current.repository, Screens.settings)
    val (stored, refreshing, error) = screen.now()
    Page(rememberPull(), refreshing, screen::again, ballFromTop = true) {
        PageTitle(stringResource(R.string.settings))
        if (stored == null) {
            if (refreshing || error == null) {
                val name = stringResource(R.string.loading)
                Column(Modifier.column().padding(top = 24.dp).semantics { contentDescription = name }) { BoneRows() }
                return@Page
            }
            LoadFailed(whyNothingCame(error), screen::again)
            // These need no answer of the server.
            Column(Modifier.column().padding(top = 56.dp), Arrangement.spacedBy(24.dp)) {
                ThisPhone()
                Appearance()
                Leave(work)
            }
            return@Page
        }
        val settings = stored.value
        if (error != null) Row(Modifier.column().padding(top = 16.dp)) { Staleness(error, stored.at) }
        val left = @Composable {
            Telegram(settings, work)
            settings.apps?.let { Checks(it, stored.at) }
        }
        val right = @Composable {
            SecuritySection(settings.security, work)
            ThisPhone()
            ContactLinks(settings, work)
            Appearance()
            Leave(work)
        }
        if (Hq.wide) {
            Row(Modifier.column().padding(top = 22.dp), Arrangement.spacedBy(64.dp)) {
                Column(Modifier.weight(1f), Arrangement.spacedBy(28.dp)) { left() }
                Column(Modifier.weight(1f), Arrangement.spacedBy(28.dp)) { right() }
            }
        } else {
            Column(Modifier.column().padding(top = 18.dp), Arrangement.spacedBy(24.dp)) {
                left()
                right()
            }
        }
    }
}

private class Toggle(
    val title: Int,
    val icon: ImageVector,
    val note: Int?,
    val isOn: (Notifications) -> Boolean,
    val with: (Notifications, Boolean) -> Notifications,
)

private val TOGGLES = listOf(
    Toggle(R.string.switch_server, Icons.ZapOff, R.string.every_five, { it.serverDown }, { all, on -> all.copy(serverDown = on) }),
    Toggle(R.string.switch_errors, Icons.ServerCrash, null, { it.errorsUp }, { all, on -> all.copy(errorsUp = on) }),
    Toggle(R.string.switch_quota, Icons.HardDrive, null, { it.quota }, { all, on -> all.copy(quota = on) }),
    Toggle(R.string.switch_reviews, Icons.Star, null, { it.lowReview }, { all, on -> all.copy(lowReview = on) }),
    Toggle(R.string.switch_stories, Icons.MessageCircle, null, { it.newStory }, { all, on -> all.copy(newStory = on) }),
)

@Composable
private fun notSaved(error: HqException?): String? = error?.let { stringResource(R.string.not_saved, whyNotDone(it)) }

@Composable
private fun Telegram(settings: Settings, work: Work) = Section(
    stringResource(R.string.telegram),
    side = { Quiet(stringResource(if (settings.telegramConnected) R.string.connected else R.string.not_connected)) },
) {
    val scope = rememberCoroutineScope()
    TOGGLES.forEachIndexed { i, toggle ->
        var error by remember { mutableStateOf<HqException?>(null) }
        SwitchRow(i == 0, toggle.icon, stringResource(toggle.title), toggle.note?.let { stringResource(it) }, toggle.isOn(settings.notifications), notSaved(error)) { on ->
            error = null
            scope.launch {
                error = work.saveNotifications({ toggle.with(it, on) }) { now, before ->
                    toggle.with(now, undone(toggle.isOn(now), on, toggle.isOn(before)))
                }
            }
        }
    }
    QuietHours(settings.notifications.quietHours, work)
}

private val USUAL = Notifications.QuietHours("22:00", "06:00")

@Composable
private fun ColumnScope.QuietHours(hours: Notifications.QuietHours?, work: Work) {
    val say = LocalSay.current
    val scope = rememberCoroutineScope()
    var error by remember { mutableStateOf<HqException?>(null) }
    /** `true` picks the beginning, `false` the end. */
    var picking by rememberSaveable { mutableStateOf<Boolean?>(null) }

    fun save(next: Notifications.QuietHours?) {
        error = null
        scope.launch {
            error = work.saveNotifications({ it.copy(quietHours = next) }) { now, before ->
                now.copy(quietHours = undone(now.quietHours, next, before.quietHours))
            }
        }
    }
    SwitchRow(
        false, Icons.Moon, stringResource(R.string.quiet_hours),
        hours?.let { stringResource(R.string.quiet_from_to, say.hour(it.from), say.hour(it.to)) },
        hours != null, notSaved(error),
    ) { on -> save(if (on) USUAL else null) }
    if (hours == null) return
    Row(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 8.dp), Arrangement.spacedBy(10.dp)) {
        Pill("${stringResource(R.string.from)} ${say.hour(hours.from)}", Modifier.weight(1f), Kind.Quiet, small = true) { picking = true }
        Pill("${stringResource(R.string.to)} ${say.hour(hours.to)}", Modifier.weight(1f), Kind.Quiet, small = true) { picking = false }
    }
    picking?.let { start ->
        TimeSheet(
            title = stringResource(if (start) R.string.from else R.string.to),
            at = if (start) hours.from else hours.to,
            other = if (start) hours.to else hours.from,
            onClose = { picking = null },
        ) { time -> save(if (start) hours.copy(from = time) else hours.copy(to = time)) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TimeSheet(title: String, at: String, other: String, onClose: () -> Unit, onPick: (String) -> Unit) {
    val (hour, minute) = at.split(':').map(String::toInt)
    val state = rememberTimePickerState(hour, minute, is24Hour = true)
    var same by remember { mutableStateOf(false) }
    Sheet(title, null, onClose) { close ->
        Box(Modifier.fillMaxWidth(), Alignment.Center) {
            // The dial needs more height than a phone on its side has.
            if (LocalWindowInfo.current.containerDpSize.height < 640.dp || largeText) TimeInput(state) else TimePicker(state)
        }
        Problem(if (same) stringResource(R.string.same_times) else null)
        SheetButtons(stringResource(R.string.cancel), close) {
            Pill(stringResource(R.string.save_time), it) {
                val time = "%02d:%02d".format(java.util.Locale.ROOT, state.hour, state.minute)
                same = time == other
                if (!same) {
                    if (time != at) onPick(time)
                    close()
                }
            }
        }
    }
}

@Composable
private fun Checks(apps: List<AppCheck>, receivedAt: Long) = Section(stringResource(R.string.apps)) {
    val now = serverNow(receivedAt, receivedAt, 30_000)
    apps.forEachIndexed { i, app ->
        val state = stateOf(app.status)
        ListRow(i == 0, height = 67.dp) {
            AppLogo(app.slug, 44.dp, 12.dp)
            RowText(app.slug.title, checkNote(app, now))
            Icon(state.icon, stringResource(state.name), Modifier.size(20.dp), state.color)
        }
    }
}

@Composable
private fun checkNote(app: AppCheck, now: Long): String {
    if (app.status == OverviewApp.Status.unreleased) return stringResource(R.string.state_unreleased)
    val at = app.checkedAt ?: return stringResource(R.string.state_unknown)
    val ago = LocalSay.current.ago(at, now).lowerFirst()
    return stringResource(
        when {
            app.status == OverviewApp.Status.down -> R.string.down_checked
            // Pairdraw has no server: what is looked at is its releases.
            app.slug == AppSlug.pairdraw -> R.string.releases_checked
            else -> R.string.checked
        },
        ago,
    )
}

/** The lock of the app, on a phone that has a finger or a face to ask for. */
@Composable
private fun ThisPhone() {
    val hq = LocalHq.current
    val activity = androidx.activity.compose.LocalActivity.current ?: return
    val on by hq.lock.enabled.collectAsStateWithLifecycle()
    // Looked at again on every return: fingers are enrolled in another app.
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
    val seen by lifecycle.currentStateFlow.collectAsStateWithLifecycle()
    val available = remember(seen) { hq.biometrics.available() }
    val scope = rememberCoroutineScope()
    var problem by remember { mutableStateOf(false) }
    Section(stringResource(R.string.this_phone)) {
        SwitchRow(
            true, Icons.Fingerprint, stringResource(R.string.lock_title),
            stringResource(if (available || on) R.string.lock_note else R.string.lock_unavailable),
            on,
            if (problem) stringResource(R.string.lock_unavailable) else null,
        ) { next ->
            problem = next && !available
            if (problem) return@SwitchRow
            if (!next) return@SwitchRow hq.lock.set(false)
            // A lock that does not open would shut the owner out.
            scope.launch { if (hq.biometrics.ask(activity) == Biometrics.Outcome.Opened) hq.lock.set(true) }
        }
    }
}

private enum class Contact { Instagram, Whatsapp }

@Composable
private fun ContactLinks(settings: Settings, work: Work) {
    var editing by rememberSaveable { mutableStateOf<Contact?>(null) }
    val contacts = settings.contacts
    Section(stringResource(R.string.site_contacts)) {
        ListRow(true, height = 67.dp, onClick = { editing = Contact.Instagram }) {
            RowIcon(Icons.AtSign)
            RowText(stringResource(R.string.instagram), "@${contacts.instagram}")
            Chevron()
        }
        ListRow(false, height = 67.dp, onClick = { editing = Contact.Whatsapp }) {
            RowIcon(Icons.Phone)
            RowText(stringResource(R.string.whatsapp), "+${contacts.whatsapp}")
            Chevron()
        }
    }
    when (editing) {
        Contact.Instagram -> ContactSheet(true, contacts.instagram, work) { editing = null }
        Contact.Whatsapp -> ContactSheet(false, contacts.whatsapp, work) { editing = null }
        null -> Unit
    }
}

@Composable
private fun ContactSheet(instagram: Boolean, value: String, work: Work, onClose: () -> Unit) {
    val attempt = rememberAttempt(work)
    var typed by rememberSaveable { mutableStateOf(if (instagram) "@$value" else "+$value") }
    var fault by rememberSaveable { mutableStateOf<ContactFault?>(null) }
    Sheet(stringResource(if (instagram) R.string.instagram else R.string.whatsapp), stringResource(R.string.contact_text), onClose, locked = attempt.busy) { close ->
        fun submit() {
            val next = if (instagram) cleanInstagram(typed) else cleanWhatsapp(typed)
            fault = if (instagram) faultOfInstagram(next) else faultOfWhatsapp(next)
            if (fault != null) return
            if (next == value) return close()
            attempt.run {
                val failed = if (instagram) {
                    work.saveContacts({ it.copy(instagram = next) }) { now, before -> now.copy(instagram = undone(now.instagram, next, before.instagram)) }
                } else {
                    work.saveContacts({ it.copy(whatsapp = next) }) { now, before -> now.copy(whatsapp = undone(now.whatsapp, next, before.whatsapp)) }
                }
                if (failed != null) throw failed
                close()
            }
        }
        val problem = when (fault) {
            ContactFault.Missing -> stringResource(if (instagram) R.string.instagram_missing else R.string.whatsapp_missing)
            ContactFault.Wrong -> stringResource(if (instagram) R.string.instagram_wrong else R.string.whatsapp_wrong)
            null -> attempt.error?.let { whyNotDone(it) }
        }
        Field(
            stringResource(if (instagram) R.string.account_name else R.string.phone_number),
            typed,
            {
                typed = it
                fault = null
                attempt.forget()
            },
            problem = problem,
            keyboard = if (instagram) KeyboardType.Ascii else KeyboardType.Phone,
            action = ImeAction.Done,
            onAction = ::submit,
        )
        SheetButtons(stringResource(R.string.cancel), close, attempt.busy) {
            Pill(stringResource(if (attempt.busy) R.string.saving else R.string.save_contact), it, busy = attempt.busy, onClick = ::submit)
        }
    }
}

@Composable
private fun Appearance() {
    val choice = LocalHq.current.theme
    val mode by choice.mode.collectAsStateWithLifecycle()
    Section(stringResource(R.string.appearance)) {
        Segments(
            listOf(
                ThemeMode.Auto to stringResource(R.string.theme_auto),
                ThemeMode.Light to stringResource(R.string.theme_light),
                ThemeMode.Dark to stringResource(R.string.theme_dark),
            ),
            mode,
            choice::set,
        )
    }
}

@Composable
private fun Leave(work: Work) {
    // Leaving in the middle of a save would lose it.
    val saving by work.saving.collectAsStateWithLifecycle()
    var going by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Quiet(stringResource(R.string.version, BuildConfig.VERSION_NAME), Modifier.weight(1f, fill = false))
        Pill(
            stringResource(if (going) R.string.signing_out else R.string.sign_out),
            Modifier.padding(start = 12.dp),
            Kind.Quiet, Icons.LogOut,
            busy = going || saving > 0, small = true, color = Hq.colors.danger,
        ) {
            going = true
            work.leave()
        }
    }
}
