package com.badrylabs.hq.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HistoryItem
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.control.Announcements
import com.badrylabs.hq.control.Ask
import com.badrylabs.hq.control.WORKPLACE
import com.badrylabs.hq.control.slug
import com.badrylabs.hq.nav.Destination

private const val TITLE_MAX = 80
private const val BODY_MAX = 500

/** Nothing is cut off while typing or pasting: what is too long is said instead. */
@Composable
private fun tooLong(text: String, most: Int): String? {
    val say = LocalSay.current
    val over = text.length - most
    return if (over > 0) stringResource(R.string.over_limit, say.count(over.toLong()), say.count(most.toLong())) else null
}

/** `pengumuman`: who gets it, the words, how it looks, and what was sent before. */
@Composable
fun AnnouncePage(app: AppSlug?, business: String?, work: Work) {
    if (app != null && app != WORKPLACE.slug) {
        return Plain(stringResource(R.string.no_inbox, app.title), stringResource(R.string.no_inbox_text)) { Tile(Icons.Megaphone) }
    }
    val hq = LocalHq.current
    val nav = LocalNav.current
    val say = LocalSay.current
    val focus = LocalFocusManager.current
    val model = viewModel(key = "announce:$business") { Announcements(hq.api, hq.control, hq.drafts, business) }
    val action = actionModel()
    SideEffect { action.onKey = { ask, key -> if (ask is Ask.Announce) model.remember(ask.audience, key) } }
    var audience by rememberSaveable { mutableStateOf(OpsAction.Audience.all) }
    var checked by rememberSaveable { mutableStateOf(false) }
    LifecycleStartEffect(model, audience) {
        model.count(audience)
        onStopOrDispose { }
    }
    LifecycleStartEffect(model) {
        model.list()
        onStopOrDispose { }
    }
    val inbox = WORKPLACE.slug.title
    val businessName = model.businessName ?: stringResource(R.string.one_business)
    val draft = model.draft
    val reach = model.reach
    val people = reach.people
    val title = draft.title.trim()
    val body = draft.body.trim()
    val titleProblem = tooLong(title, TITLE_MAX) ?: if (checked && title.isEmpty()) stringResource(R.string.title_missing) else null
    val bodyProblem = tooLong(body, BODY_MAX) ?: if (checked && body.isEmpty()) stringResource(R.string.body_missing) else null
    val send = {
        checked = true
        if (people != null && people > 0 && title.isNotEmpty() && body.isNotEmpty() && title.length <= TITLE_MAX && body.length <= BODY_MAX) {
            focus.clearFocus()
            action.open(
                Ask.Announce(title, body, audience, business, business?.let { businessName }, people),
                draft.sent?.takeIf { it.audience == audience }?.key,
            )
        }
    }
    val form = @Composable {
        Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Segments(
                    listOf(
                        OpsAction.Audience.all to stringResource(R.string.all),
                        OpsAction.Audience.owner to stringResource(R.string.to_owners),
                        OpsAction.Audience.admin to stringResource(R.string.to_admins),
                    ),
                    audience,
                    { audience = it },
                    if (Hq.wide) Modifier.widthIn(max = 320.dp) else Modifier,
                )
                if (business != null) {
                    Removable(stringResource(R.string.only_business, businessName), stringResource(R.string.to_everybody, businessName)) { nav.go(Destination.Announcements) }
                }
            }
            Field(stringResource(R.string.title), draft.title, { model.write(it, draft.body) }, problem = titleProblem, prose = true)
            Field(stringResource(R.string.body), draft.body, { model.write(draft.title, it) }, problem = bodyProblem, prose = true, lines = 5, action = ImeAction.Default)
            Pill(
                when (people) {
                    null -> stringResource(R.string.send)
                    0L -> stringResource(R.string.nobody_to_send)
                    else -> stringResource(R.string.send_to, say.count(people))
                },
                Modifier.fillMaxWidth(),
                icon = Icons.Send,
                enabled = people != null && people > 0,
                onClick = send,
            )
        }
    }
    val again = {
        model.count(audience)
        model.list()
    }
    Box(Modifier.imePadding()) {
        Page(rememberPull(), reach.loading, again, ballFromTop = true) {
            Hero(
                people?.let(say::count) ?: "–",
                stringResource(R.string.will_receive),
                list = true,
                note = {
                    val error = reach.error
                    when {
                        error != null && people != null -> Staleness(error, reach.at)
                        error != null -> Note(silenceOf(error, inbox) ?: whyNothingCame(error))
                        business == null -> Note(stringResource(R.string.via_inbox, inbox))
                        else -> Note(stringResource(R.string.via_inbox_of, businessName, inbox))
                    }
                },
            )
            if (reach.error != null && people == null) {
                Row(Modifier.column().padding(top = 14.dp)) { Pill(stringResource(R.string.retry), kind = Kind.Quiet, small = true, onClick = again) }
            }
            if (Hq.widest) {
                Row(Modifier.column().padding(top = 42.dp), Arrangement.SpaceBetween) {
                    Box(Modifier.weight(1f, fill = false).widthIn(max = 600.dp)) { form() }
                    Column(Modifier.padding(start = 64.dp).width(320.dp), Arrangement.spacedBy(22.dp)) {
                        Preview(title, body)
                        EarlierOnes(model)
                    }
                }
            } else {
                Column(Modifier.column().padding(top = 18.dp), Arrangement.spacedBy(28.dp)) {
                    form()
                    EarlierOnes(model)
                }
            }
        }
    }
    val sentBefore = (action.sheet?.ask as? Ask.Announce)?.let { ask -> action.sheet?.unsure == true && draft.sent?.audience == ask.audience } == true
    ActionSheet(action, note = if (sentBefore) stringResource(R.string.sent_before) else null) { done ->
        val sentTo = done.recipients ?: (done.ask as Ask.Announce).people
        model.sent()
        checked = false
        work.tell(hq.resources.getString(R.string.sent_to, say.count(sentTo)))
    }
}

/**
 * The entry as the inbox of CatatKerja draws it, in the colours of that app: unread, the title on
 * one line, two lines of text. Only where there is room beside the form, as drawn.
 */
@Composable
private fun Preview(title: String, body: String) {
    val dark = Hq.dark
    fun pick(light: Long, night: Long) = Color(if (dark) night else light)
    val name = stringResource(R.string.preview)
    Box(
        Modifier.fillMaxWidth().height(440.dp).background(pick(0xFFF3F5F8, 0xFF09090B), RoundedCornerShape(32.dp)).padding(horizontal = 14.dp)
            .semantics { contentDescription = name },
        Alignment.Center,
    ) {
        Row(
            Modifier.fillMaxWidth().background(pick(0xFFFFFFFF, 0xFF151517), RoundedCornerShape(14.dp)).padding(horizontal = 16.dp, vertical = 14.dp),
            Arrangement.spacedBy(14.dp),
        ) {
            val quiet = pick(0xFF3F4A59, 0xFFB4B4BC)
            Box(Modifier.padding(top = 2.dp).size(40.dp).background(pick(0xFFE8EFFE, 0xFF20242E), RoundedCornerShape(12.dp)), Alignment.Center) {
                Icon(Icons.Megaphone, null, Modifier.size(19.dp), pick(0xFF1D4ED8, 0xFF8FB2FF))
            }
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(8.dp).background(Color(0xFF2563EB), CircleShape))
                    Text(
                        title.ifEmpty { stringResource(R.string.title) },
                        color = pick(0xFF0F1722, 0xFFF4F4F5),
                        style = Type.body.copy(fontWeight = FontWeight.SemiBold),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Text(body.ifEmpty { stringResource(R.string.preview_body) }, color = quiet, style = Type.second, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(stringResource(R.string.just_now), color = quiet, style = Type.tiny)
            }
        }
    }
}

/** The announcements that were sent or tried, the newest first. */
@Composable
private fun EarlierOnes(model: Announcements) {
    val earlier = model.earlier
    val error = earlier.error
    val name = stringResource(R.string.earlier)
    Column(Modifier.fillMaxWidth().semantics { contentDescription = name }) {
        when {
            earlier.pages.isEmpty() && (earlier.loading || error == null) -> Said(stringResource(R.string.loading_earlier))
            earlier.pages.isEmpty() -> Again(whyNothingCame(error!!)) { model.list() }
            earlier.items.isEmpty() -> Said(stringResource(R.string.no_earlier))
            else -> earlier.items.forEachIndexed { i, item -> EarlierRow(item, i == 0) }
        }
        if (earlier.hasMore) {
            Pill(
                stringResource(if (earlier.loading) R.string.loading_short else R.string.see_older),
                Modifier.fillMaxWidth().padding(top = 8.dp),
                Kind.Quiet,
                small = true,
                busy = earlier.loading,
            ) { model.list(more = true) }
        }
    }
}

@Composable
private fun Said(text: String) = Text(text, Modifier.padding(vertical = 16.dp), Hq.colors.inkSecond, style = Type.body)

@Composable
private fun EarlierRow(item: HistoryItem, first: Boolean) = Column {
    val say = LocalSay.current
    val recipients = item.announcement?.recipients
    val outcome = when {
        item.result == HistoryItem.Result.pending -> stringResource(R.string.result_unknown)
        item.result == HistoryItem.Result.failed -> stringResource(R.string.not_sent)
        recipients == null -> stringResource(R.string.was_sent)
        else -> say.people(recipients)
    }
    ListRow(first, height = 66.dp) {
        when (item.result) {
            HistoryItem.Result.pending -> RowIcon(Icons.CircleQuestionMark, Look.Unsure)
            HistoryItem.Result.failed -> RowIcon(Icons.X, Look.Danger)
            else -> RowIcon(Icons.Check, Look.Ok)
        }
        RowText(item.announcement?.title ?: stringResource(R.string.announcement), "${say.day(dayOf(millis(item.at)))} · $outcome")
    }
}
