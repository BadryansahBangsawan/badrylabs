package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.badrylabs.hq.R
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.control.Events
import com.badrylabs.hq.control.One
import com.badrylabs.hq.control.slug
import java.time.LocalDate

enum class BusinessTab { Summary, History }

@Composable
fun BusinessTabs(tab: BusinessTab, onChoose: (BusinessTab) -> Unit) = Segments(
    listOf(BusinessTab.Summary to stringResource(R.string.tab_summary), BusinessTab.History to stringResource(R.string.tab_history)),
    tab,
    onChoose,
    Modifier.padding(top = if (Hq.wide) 20.dp else 18.dp),
)

@Composable
private fun whySilent(error: HqException, app: OpsAppSlug) = silenceOf(error, app.slug.title) ?: whyNothingCame(error)

/** What a business does and is. The list knows some of it, the rest comes with a read of its own. */
@Composable
fun BusinessSummary(app: OpsAppSlug, row: OpsOrganization, state: One.State, onRetry: () -> Unit) {
    val say = LocalSay.current
    val detail = state.detail
    val coming = detail == null && state.error == null
    Column(Modifier.padding(top = 28.dp)) {
        when {
            detail != null -> Numbers(app, detail)
            coming -> {
                val name = stringResource(R.string.loading_details)
                Column(Modifier.semantics { contentDescription = name }) {
                    Bone(Modifier.fillMaxWidth().height(56.dp), 20.dp)
                    Bone(Modifier.padding(top = 28.dp).fillMaxWidth().height(156.dp), 20.dp)
                    Bone(Modifier.padding(top = 18.dp).fillMaxWidth().height(152.dp), 20.dp)
                }
            }
            else -> {
                ActivityBars(row.activity, 30, Modifier.fillMaxWidth().height(56.dp))
                PartFailed(whySilent(state.error!!, app), onRetry, Modifier.padding(top = 12.dp))
            }
        }
    }
    val limits = detail?.limits
    val ofLimit = @Composable { used: Long, limit: Long? ->
        if (limit == null) say.count(used) else stringResource(R.string.used_of, say.count(used), say.count(limit))
    }
    Facts(
        listOf(
            stringResource(R.string.owner) to row.ownerName.ifEmpty { stringResource(R.string.nobody) },
            stringResource(R.string.employees) to ofLimit(row.employees, limits?.employees),
            stringResource(R.string.branches) to ofLimit(row.branches, limits?.branches),
            stringResource(R.string.storage) to if (coming) null else detail?.storageBytes?.let(say::bytes) ?: "–",
            stringResource(R.string.since) to say.fullDay(row.createdAt),
        ),
        Modifier.padding(top = 18.dp),
    )
    if (!detail?.notes.isNullOrEmpty()) Notes(detail.notes)
}

/** The steps the apps have today, in the language of the phone. A new one comes with its own words. */
private val STEPS = mapOf(
    "branch_location" to R.string.step_branch_location,
    "employees" to R.string.step_employees,
    "employee_logins" to R.string.step_employee_logins,
)

@Composable
private fun Numbers(app: OpsAppSlug, detail: OpsOrganizationDetail) {
    val numbers = businessNumbers(detail.sections)
    if (numbers.isEmpty()) {
        Text(stringResource(R.string.no_business_numbers), color = Hq.colors.inkSecond, style = Type.body)
    } else {
        PickNumbers(stringResource(R.string.business_numbers), numbers, Hq.colors.of(app.slug), dayOf(System.currentTimeMillis()).toString(), inPanel = true)
    }
    if (detail.setup.isEmpty()) return
    val say = LocalSay.current
    val done = stringResource(R.string.used_of, say.count(detail.setup.count { it.done }.toLong()), say.count(detail.setup.size.toLong()))
    Section(stringResource(R.string.setup), Modifier.padding(top = 18.dp), side = { Quiet(done) }) {
        for (step in detail.setup) {
            Row(
                Modifier.fillMaxWidth().heightIn(min = 36.dp).padding(vertical = 4.dp).semantics(mergeDescendants = true) {},
                Arrangement.spacedBy(12.dp),
                Alignment.CenterVertically,
            ) {
                Icon(
                    if (step.done) Icons.CircleCheck else Icons.CircleDashed,
                    stringResource(if (step.done) R.string.step_done else R.string.step_open),
                    Modifier.size(20.dp),
                    if (step.done) Hq.colors.ok else Hq.colors.inkSecond,
                )
                Text(STEPS[step.key]?.let { stringResource(it) } ?: step.label, Modifier.weight(1f), if (step.done) Hq.colors.ink else Hq.colors.inkSecond, style = Type.body)
            }
        }
    }
}

@Composable
private fun Notes(notes: List<OpsOrganizationDetail.Note>) = Section(stringResource(R.string.notes), Modifier.padding(top = 30.dp)) {
    notes.forEachIndexed { i, note ->
        if (i > 0) Rule()
        Column(Modifier.padding(vertical = 12.dp).semantics(mergeDescendants = true) {}) {
            Text(note.text, style = Type.body)
            Text(LocalSay.current.fullDay(note.createdAt), Modifier.padding(top = 4.dp), Hq.colors.inkSecond, style = Type.second)
        }
    }
}

/** What happened in a business, a page of it at a time. [onTurned] brings its top back into view. */
@Composable
fun BusinessHistory(app: OpsAppSlug, id: String, onTurned: suspend () -> Unit) {
    val control = LocalHq.current.control
    val model = viewModel(key = "events") { Events(control, app, id) }
    val state by model.state.collectAsStateWithLifecycle()
    // Kept when the phone is turned, and gone with the tab: another look starts at the newest.
    var page by rememberSaveable { mutableIntStateOf(1) }
    var turned by remember { mutableStateOf(false) }
    LaunchedEffect(model) { if (model.state.value.page != page) model.turn(page) }
    val answer = state.answer
    val error = state.error
    if (answer == null) {
        if (error != null) return PartFailed(whySilent(error, app), model::load, Modifier.padding(top = 20.dp))
        val name = stringResource(R.string.loading_history)
        Column(Modifier.padding(top = 28.dp).semantics { contentDescription = name }) { repeat(5) { BoneEvent() } }
        return
    }
    LaunchedEffect(answer.page) {
        if (turned) onTurned()
        turned = false
    }
    val say = LocalSay.current
    val today = say.day(state.at)
    val days = remember(answer) { answer.items.distinctBy { it.id }.groupBy { say.day(millis(it.at)) }.toList() }
    // The page that is still there while the next one is on its way steps back.
    Column(Modifier.padding(top = 20.dp).graphicsLayer { alpha = if (state.page != answer.page && error == null) 0.6f else 1f }, Arrangement.spacedBy(27.dp)) {
        if (error != null) PartFailed(oldSince(error, state.at), model::load)
        if (days.isEmpty()) {
            Text(stringResource(if (answer.page > 1) R.string.empty_page else R.string.no_events), Modifier.padding(vertical = 12.dp), Hq.colors.inkSecond, style = Type.body)
        }
        for ((day, events) in days) {
            Column {
                Text(say.shortHeading(day, today), Modifier.heightIn(min = 29.dp).padding(top = 6.dp).semantics { heading() }, Hq.colors.inkSecond, style = Type.smallStrong)
                events.forEachIndexed { i, event ->
                    ListRow(i == 0, height = 76.dp) {
                        RowIcon(eventIcon(event.label))
                        RowText(event.label, event.actorName.ifBlank { stringResource(R.string.no_name) })
                        Text(say.clock(millis(event.at)), style = Type.strong)
                    }
                }
            }
        }
        Pager(answer.page, answer.pageSize, answer.total) {
            page = it
            turned = true
            model.turn(it)
        }
    }
}

@Composable
private fun BoneEvent() = Row(Modifier.height(76.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
    Bone(Modifier.size(44.dp), 14.dp)
    Bone(Modifier.size(160.dp, 16.dp))
}

/** `Hari ini`, `Kemarin`, `28 Des`. */
private fun Say.shortHeading(day: LocalDate, today: LocalDate): String = when {
    day >= today.minusDays(1) -> heading(day, today)
    day.year == today.year -> day(day)
    else -> fullDay(day)
}
