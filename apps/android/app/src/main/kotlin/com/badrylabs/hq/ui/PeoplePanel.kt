package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.badrylabs.hq.R
import com.badrylabs.hq.api.OpsAccount
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.OpsRow
import com.badrylabs.hq.control.Ask
import com.badrylabs.hq.control.Deed
import com.badrylabs.hq.control.One
import com.badrylabs.hq.control.Shelf
import com.badrylabs.hq.control.WORKPLACE
import com.badrylabs.hq.control.askOf
import com.badrylabs.hq.control.deedsOf
import com.badrylabs.hq.control.isStopped
import com.badrylabs.hq.control.whoIs
import com.badrylabs.hq.nav.Destination

/** `detail-pengguna` and `detail-usaha`: one person or business with everything that can be done. */
@Composable
fun PeoplePanel(to: Destination, work: Work) {
    val nav = LocalNav.current
    val control = LocalHq.current.control
    val (app, id) = when (to) {
        is Destination.Person -> to.app to to.id
        is Destination.Business -> WORKPLACE to to.id
        else -> return
    }
    val shelf = if (to is Destination.Person) Shelf.People else Shelf.Businesses
    val model = viewModel(key = "one") { One(control, app, shelf, id) }
    val state by model.state.collectAsStateWithLifecycle()
    val row = state.row
    val close = { nav.close(to) }
    val action = actionModel()
    var last by rememberSaveable { mutableStateOf<Deed?>(null) }
    PanelHead(stringResource(if (shelf == Shelf.People) R.string.role_user else R.string.history_business), close) {
        if (row != null) OpsTile(row, 56.dp)
    }
    val scroll = rememberScrollState()
    Column(Modifier.verticalScroll(scroll).panelRoom()) {
        when {
            row != null -> {
                val ask = { it: Ask ->
                    last = null
                    action.open(it)
                }
                Head(row, last)
                when (row) {
                    is OpsAccount -> {
                        PersonFacts(row, System.currentTimeMillis())
                        Deeds(app, row, null, ask)
                    }
                    is OpsOrganization -> {
                        var tab by rememberSaveable { mutableStateOf(BusinessTab.Summary) }
                        BusinessTabs(tab) { tab = it }
                        if (tab == BusinessTab.History) {
                            BusinessHistory(app, row.id) { scroll.animateScrollTo(0) }
                        } else {
                            BusinessSummary(app, row, state, model::load)
                            Deeds(app, row, state.detail?.limits, ask)
                        }
                    }
                }
            }
            state.gone -> {
                Text(stringResource(if (shelf == Shelf.People) R.string.person_gone else R.string.business_gone), Modifier.padding(vertical = 24.dp), style = Type.body)
                Pill(stringResource(R.string.back_to_list), Modifier.fillMaxWidth(), Kind.Quiet, onClick = close)
            }
            state.error != null -> LoadFailed(whyNothingCame(state.error!!), model::load)
            else -> {
                val name = stringResource(R.string.loading_detail)
                Column(Modifier.padding(top = 24.dp).semantics { contentDescription = name }, Arrangement.spacedBy(24.dp)) {
                    Bone(Modifier.size(200.dp, 28.dp))
                    Bone(Modifier.fillMaxWidth().height(96.dp), 20.dp)
                }
            }
        }
    }
    // Outside of what is shown of the row: a deletion without an answer may have taken that away.
    val resources = LocalHq.current.resources
    ActionSheet(action) { done ->
        val ask = done.ask as Ask.Do
        if (ask.deed.deletes) {
            work.tell(resources.getString(ask.deed.done, ask.who))
            close()
        } else {
            last = ask.deed
        }
    }
}

/** Who or what it is, and what was just done to it. */
@Composable
private fun ColumnScope.Head(row: OpsRow, last: Deed?) {
    val who = whoIs(row, stringResource(R.string.this_account))
    Text(nameOf(row), Modifier.padding(top = 24.dp).semantics { heading() }, style = Type.name)
    Summary(row, System.currentTimeMillis())
    last?.let { deed ->
        Row(
            Modifier.padding(top = 12.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            Arrangement.spacedBy(6.dp),
            Alignment.CenterVertically,
        ) {
            Icon(Icons.CircleCheck, null, Modifier.size(17.dp), Hq.colors.ok)
            Text(stringResource(deed.done, who), style = Type.smallStrong)
        }
    }
}

/** Everything that can be done with it. */
@Composable
private fun Deeds(app: OpsAppSlug, row: OpsRow, limits: OpsOrganizationDetail.Limits?, onAsk: (Ask) -> Unit) {
    val nav = LocalNav.current
    var freezeFirst by rememberSaveable { mutableStateOf(false) }
    val nobody = stringResource(R.string.this_account)
    val who = whoIs(row, nobody)
    val ask = { deed: Deed -> onAsk(askOf(app, deed, row, nobody, limits)) }
    Column(Modifier.padding(top = 24.dp)) {
        var first = true
        val line = @Composable { icon: ImageVector, label: String, danger: Boolean, onClick: () -> Unit ->
            PanelAction(icon, label, first, danger, onClick)
            first = false
        }
        if (row is OpsOrganization) {
            if (row.employees > 0) line(Icons.Users, stringResource(R.string.see_employees, LocalSay.current.count(row.employees)), false) { nav.open(Destination.BusinessPeople(row.id)) }
            // Nobody can read it while the business is frozen.
            if (!row.isStopped) line(Icons.Megaphone, stringResource(R.string.send_announcement), false) { nav.open(Destination.Announce(row.id)) }
        }
        for (deed in deedsOf(app, row, limits)) {
            line(deed.icon, stringResource(deed.label), deed.danger) {
                if (deed == Deed.DeleteBusiness && !row.isStopped) freezeFirst = true else ask(deed)
            }
        }
    }
    if (freezeFirst) {
        Question(
            title = stringResource(R.string.freeze_first, who),
            text = stringResource(R.string.freeze_first_text),
            go = stringResource(R.string.freeze),
            onGo = {
                freezeFirst = false
                ask(Deed.Freeze)
            },
            onStay = { freezeFirst = false },
            danger = true,
        )
    }
}

private val Deed.icon
    get() = when (this) {
        Deed.Limits -> Icons.SlidersHorizontal
        Deed.Freeze -> Icons.Snowflake
        Deed.Activate -> Icons.Store
        Deed.DeleteBusiness, Deed.DeleteAccount -> Icons.Trash2
        Deed.SignOut -> Icons.LogOut
        Deed.ResetPassword -> Icons.KeyRound
        Deed.Enable -> Icons.User
        Deed.Disable -> Icons.UserX
    }

@Composable
private fun Summary(row: OpsRow, now: Long) {
    val c = Hq.colors
    val email = (row as? OpsAccount)?.email?.ifEmpty { null }
    if (row.isStopped) {
        Row(Modifier.padding(top = 4.dp)) {
            Text(lastOf(row, now), color = c.danger, style = Type.smallStrong)
            if (email != null) Text(" · $email", color = c.inkSecond, style = Type.small)
        }
        return
    }
    val text = when (row) {
        is OpsAccount -> email ?: stringResource(R.string.no_email)
        is OpsOrganization -> row.lastActiveAt?.let { stringResource(R.string.last_active, LocalSay.current.daysAgo(it, now).lowerFirst()) } ?: stringResource(R.string.never_active)
    }
    Text(text, Modifier.padding(top = 4.dp), c.inkSecond, style = Type.small)
}

@Composable
private fun PersonFacts(row: OpsAccount, now: Long) {
    val say = LocalSay.current
    val signedIn = row.lastSignInAt?.let { "${say.daysAgo(it, now)} ${say.clock(millis(it))}" } ?: stringResource(R.string.never)
    Facts(
        listOfNotNull(
            // Everybody is a plain user where there are no businesses.
            if (row.role == OpsAccount.Role.user) null else stringResource(R.string.role) to roleOf(row.role),
            row.organizationName?.ifEmpty { null }?.let { stringResource(R.string.history_business) to it },
            stringResource(R.string.last_sign_in) to signedIn,
            stringResource(R.string.devices) to say.count(row.devices),
        ),
    )
}

/** What is known, by its name. A value that is still on its way is `null`. */
@Composable
fun Facts(facts: List<Pair<String, String?>>, modifier: Modifier = Modifier.padding(top = 31.dp)) = Column(modifier) {
    facts.forEachIndexed { i, (name, value) ->
        if (i > 0) Rule()
        Row(
            Modifier.fillMaxWidth().heightIn(min = 50.dp).padding(vertical = 8.dp).semantics(mergeDescendants = true) {},
            Arrangement.spacedBy(24.dp),
            Alignment.CenterVertically,
        ) {
            Text(name, color = Hq.colors.inkSecond, style = Type.body)
            if (value == null) {
                Box(Modifier.weight(1f), Alignment.CenterEnd) { Bone(Modifier.size(56.dp, 16.dp)) }
            } else {
                Text(value, Modifier.weight(1f), style = Type.strong, textAlign = TextAlign.End)
            }
        }
    }
}
