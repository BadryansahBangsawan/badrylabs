package com.badrylabs.hq.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import com.badrylabs.hq.R
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.api.StoryState
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.nav.Destination

/** The top of a panel: on a phone a way back and its title, on a tablet its subject and a cross. */
@Composable
fun PanelHead(title: String, onClose: () -> Unit, subject: @Composable () -> Unit) {
    if (!Hq.wide) return PhoneBar(title, onClose)
    Row(Modifier.fillMaxWidth().padding(start = 28.dp, end = 28.dp, top = 28.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Box(Modifier.weight(1f)) { subject() }
        RoundButton(Icons.X, stringResource(R.string.close), onClick = onClose)
    }
}

@Composable
fun Modifier.panelRoom(): Modifier = if (Hq.wide) padding(horizontal = 28.dp).padding(bottom = 28.dp) else padding(horizontal = 20.dp).padding(bottom = 24.dp).navigationBarsPadding()

/** One story with everything that can be done with it. Opening a new one marks it read. */
@Composable
fun StoryPanel(to: Destination.Story, work: Work) {
    val nav = LocalNav.current
    val screen = live(LocalHq.current.repository, Screens.story(to.id))
    val (stored, refreshing, error) = screen.now()
    val story = stored?.value
    val close = { nav.close(to) }
    PanelHead(stringResource(R.string.story), close) {
        Box(Modifier.size(56.dp).background(Hq.colors.soft, CircleShape), Alignment.Center) {
            val first = story?.name?.trim()?.let { if (it.isEmpty()) "" else String(Character.toChars(it.codePointAt(0))) }
            Text(first.orEmpty().uppercase(), Modifier.semantics { hideFromAccessibility() }, style = Type.big)
        }
    }
    Column(Modifier.verticalScroll(rememberScrollState()).panelRoom()) {
        when {
            story != null -> StoryContent(story, stored.at, work, to.answer, close)
            refreshing || error == null -> Column(Modifier.padding(top = 24.dp), Arrangement.spacedBy(24.dp)) {
                Bone(Modifier.size(200.dp, 28.dp))
                Bone(Modifier.fillMaxWidth().heightIn(min = 96.dp), 20.dp)
            }
            else -> LoadFailed(whyNothingCame(error), screen::again)
        }
    }
}

@Composable
private fun ColumnScope.StoryContent(story: Story, receivedAt: Long, work: Work, answerAtOnce: Boolean, onClose: () -> Unit) {
    val say = LocalSay.current
    val context = LocalContext.current
    val now = serverNow(receivedAt, receivedAt, 30_000)
    var asking by rememberSaveable { mutableStateOf(false) }
    var noApp by remember { mutableStateOf(false) }

    val answer = answerLink(story, stringResource(R.string.greeting, story.name), stringResource(R.string.greeting_subject))
    val send = { link: AnswerLink ->
        noApp = try {
            context.startActivity(Intent(if (link.byMail) Intent.ACTION_SENDTO else Intent.ACTION_VIEW, link.address.toUri()))
            if (story.state != StoryState.answered) work.setStateSoon(story, StoryState.answered)
            false
        } catch (_: ActivityNotFoundException) {
            true
        }
    }

    // Once per opening: a failed attempt leaves the story new, and that is the truth.
    var marked by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(story.id) {
        if (marked) return@LaunchedEffect
        marked = true
        if (answerAtOnce && answer != null) send(answer)
        if (story.state == StoryState.NEW && (!answerAtOnce || answer == null || noApp)) work.setStateSoon(story, StoryState.read)
    }

    Text(story.name, Modifier.padding(top = 24.dp).semantics { heading() }, style = Type.name)
    val facts = listOfNotNull(
        story.contact,
        say.recent(story.createdAt, now),
        if (story.state == StoryState.answered) stringResource(R.string.story_answered) else null,
    )
    Text(facts.joinToString(" · "), Modifier.padding(top = 4.dp), Hq.colors.inkSecond, style = Type.small)
    SelectionContainer { Text(story.text, Modifier.padding(vertical = 24.dp), style = Type.read) }

    if (answer != null) {
        Pill(stringResource(if (answer.byMail) R.string.answer_email else R.string.answer_whatsapp), Modifier.fillMaxWidth(), icon = Icons.Reply) { send(answer) }
        Problem(if (noApp) stringResource(R.string.no_app_for_this) else null)
    }
    Column(Modifier.padding(top = 16.dp)) {
        val answered = story.state == StoryState.answered
        if (answered) PanelAction(Icons.MailOpen, stringResource(R.string.mark_unanswered), first = true) { work.setStateSoon(story, StoryState.read) }
        val archived = story.state == StoryState.archived
        PanelAction(
            if (archived) Icons.ArchiveRestore else Icons.Archive,
            stringResource(if (archived) R.string.unarchive else R.string.archive),
            first = !answered,
        ) {
            onClose()
            work.archiveSoon(story)
        }
        PanelAction(Icons.Trash2, stringResource(R.string.delete_story), danger = true) { asking = true }
    }
    if (asking) DeleteQuestion(story, work, { asking = false }, onClose)
}

@Composable
private fun DeleteQuestion(story: Story, work: Work, onStay: () -> Unit, onGone: () -> Unit) {
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    Question(
        title = stringResource(R.string.delete_question, story.name),
        text = stringResource(R.string.delete_text),
        go = stringResource(R.string.delete_story),
        onGo = {
            busy = true
            failed = false
            work.run {
                val gone = work.delete(story)
                busy = false
                failed = !gone
                if (gone) onGone()
            }
        },
        onStay = onStay,
        busy = if (busy) stringResource(R.string.deleting) else null,
        danger = true,
        problem = if (failed) stringResource(R.string.delete_failed) else null,
    )
}

/** One thing that can be done with what a panel shows. */
@Composable
fun PanelAction(icon: ImageVector, label: String, first: Boolean = false, danger: Boolean = false, onClick: () -> Unit) {
    val color = if (danger) Hq.colors.danger else Hq.colors.ink
    if (!first) Rule()
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).clickable(role = Role.Button, onClick = onClick).heightIn(min = 57.dp).padding(vertical = 8.dp),
        Arrangement.spacedBy(14.dp),
        Alignment.CenterVertically,
    ) {
        Icon(icon, null, Modifier.size(19.dp), color)
        Text(label, Modifier.weight(1f), color, style = Type.strong)
        Chevron()
    }
}
