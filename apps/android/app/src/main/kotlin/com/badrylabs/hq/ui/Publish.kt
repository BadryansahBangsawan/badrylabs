package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.Site
import com.badrylabs.hq.api.SiteDraft
import com.badrylabs.hq.api.SiteSnapshot

/** The last look before visitors see it, the way back, and the word that it is live. */
@Composable
fun PublishSheet(
    site: Site,
    /** Words of the editor that the server does not have yet. */
    draft: SiteDraft?,
    work: Work,
    onPublished: () -> Unit,
    onClose: () -> Unit,
) {
    val say = LocalSay.current
    val attempt = rememberAttempt(work)
    // What the sheet asks about stays while the site changes under it.
    val changes = remember { pendingChanges(draft ?: site.draft, site.published, site.hasChanges) }
    val published = remember { site.published }
    val previous = remember { site.previousVersion }
    var reverting by rememberSaveable { mutableStateOf(false) }
    var live by remember { mutableStateOf<SiteSnapshot?>(null) }
    fun run(action: suspend () -> SiteSnapshot) = attempt.run {
        live = action()
        onPublished()
    }

    live?.let { now ->
        val web = LocalUriHandler.current
        Sheet(stringResource(R.string.is_live, now.version), stringResource(R.string.live_text, say.clock(millis(now.publishedAt))), onClose) { close ->
            SheetButtons(stringResource(R.string.close), close) {
                Pill(stringResource(R.string.open_site), it, icon = Icons.ArrowUpRight) { runCatching { web.openUri(SITE_URL) } }
            }
        }
        return
    }
    if (reverting && previous != null) {
        Question(
            title = stringResource(R.string.revert_question, previous),
            text = stringResource(R.string.revert_text, previous),
            go = stringResource(R.string.revert_to, previous),
            onGo = { run(work::revert) },
            onStay = onClose,
            busy = if (attempt.busy) stringResource(R.string.reverting) else null,
            problem = attempt.error?.let { whyNotDone(it) },
        )
        return
    }
    if (changes.isEmpty()) {
        val at = published?.let { millis(it.publishedAt) }
        Sheet(
            if (published == null) stringResource(R.string.never_published) else stringResource(R.string.live_now, published.version),
            if (at == null) stringResource(R.string.no_changes_text) else stringResource(R.string.published_at, say.day(dayOf(at)), say.clock(at)),
            onClose,
        ) { close ->
            SheetButtons(stringResource(R.string.close), close, main = if (previous == null) null else {
                { Pill(stringResource(R.string.revert_to, previous), it, Kind.Quiet) { reverting = true } }
            })
        }
        return
    }
    Question(
        title = if (published == null) stringResource(R.string.publish_first) else stringResource(R.string.publish_question, changes.size),
        text = null,
        go = stringResource(R.string.publish),
        onGo = { run { work.publish(draft) } },
        onStay = onClose,
        busy = if (attempt.busy) stringResource(R.string.publishing) else null,
        problem = attempt.error?.let { whyNotDone(it) },
    ) {
        changes.forEachIndexed { i, change ->
            if (i > 0) Rule()
            Column(Modifier.semantics(mergeDescendants = true) {}.padding(vertical = 12.dp)) {
                Text(listOfNotNull(change.app?.title, nameOf(change.what)).joinToString(), style = Type.strong)
                Text(textOf(change), Modifier.padding(top = 3.dp), Hq.colors.inkSecond, style = Type.body)
            }
        }
        // Leaving words behind in the editor to go back would lose them.
        if (draft == null && previous != null && !attempt.busy) {
            Pill(stringResource(R.string.revert_to, previous), Modifier.fillMaxWidth().padding(top = 16.dp), Kind.Quiet) { reverting = true }
        }
    }
}

@Composable
private fun nameOf(what: SiteChange.What) = stringResource(
    when (what) {
        SiteChange.What.Apps -> R.string.change_apps
        SiteChange.What.NewApp -> R.string.change_new_app
        SiteChange.What.Status -> R.string.status
        SiteChange.What.Title -> R.string.title
        SiteChange.What.TitleEn -> R.string.change_title_en
        SiteChange.What.Button -> R.string.button
        SiteChange.What.ButtonEn -> R.string.change_button_en
        SiteChange.What.Link -> R.string.link
        SiteChange.What.Order -> R.string.change_order
        SiteChange.What.Contacts -> R.string.change_contacts
    },
)

@Composable
private fun textOf(change: SiteChange): String {
    val status = change.status
    return when {
        change.what == SiteChange.What.Contacts -> stringResource(R.string.change_contacts_text)
        status != null && change.from != null -> stringResource(R.string.change_status, nameOf(change.from), nameOf(status))
        status != null -> nameOf(status)
        change.what == SiteChange.What.Link && change.to.isEmpty() -> stringResource(R.string.change_removed)
        else -> change.to
    }
}
