package com.badrylabs.hq.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.badrylabs.hq.R
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.control.ActionModel
import com.badrylabs.hq.control.Ask
import com.badrylabs.hq.control.Deed
import com.badrylabs.hq.control.TypedLimits
import com.badrylabs.hq.control.isFinal
import com.badrylabs.hq.control.slug

/** Everything the sheet says about one action. */
private class Words(val title: String, val text: String, val go: String, val busy: String, val danger: Boolean)

@Composable
private fun wordsOf(ask: Ask): Words {
    val say = LocalSay.current
    val app = ask.app.slug.title
    return when (ask) {
        is Ask.Do -> {
            val deed = ask.deed
            Words(
                stringResource(deed.title, ask.who),
                stringResource(deed.textIn(ask.app), ask.who, say.count(ask.employees), ask.email.orEmpty(), say.count(ask.branches)),
                stringResource(deed.label),
                stringResource(deed.busy),
                deed.danger,
            )
        }
        is Ask.Announce -> {
            val people = say.count(ask.people)
            Words(
                stringResource(R.string.send_to_question, people),
                if (ask.business == null) {
                    stringResource(R.string.send_text, ask.title, app)
                } else {
                    stringResource(R.string.send_text_of, ask.title, ask.businessName ?: stringResource(R.string.one_business), app)
                },
                stringResource(R.string.send_to, people),
                stringResource(R.string.sending),
                danger = false,
            )
        }
    }
}

/** Lives with the screen that opened the sheet, through a turn of the phone and a new process. */
@Composable
fun actionModel(): ActionModel {
    val control = LocalHq.current.control
    return viewModel(key = "action") { ActionModel(control, createSavedStateHandle()) }
}

/** What will happen, the name when it is hard to undo, and a code; then how it ended. */
@Composable
fun ActionSheet(model: ActionModel, note: String? = null, onDone: (ActionModel.Done) -> Unit) {
    val tell by rememberUpdatedState(onDone)
    val done = model.done
    LaunchedEffect(done) {
        if (done == null) return@LaunchedEffect
        model.told()
        tell(done)
    }
    val sheet = model.sheet ?: return
    val app = sheet.ask.app.slug.title
    val error = model.error
    val refused = error?.takeIf { !model.busy }?.let { whyRefused(it, sheet.ask, app) }
    val words = wordsOf(sheet.ask)
    val (title, text) = when {
        model.unknown -> stringResource(R.string.unknown_title) to stringResource(R.string.unknown_text, app)
        refused != null -> stringResource(R.string.refused_title) to refused
        else -> words.title to words.text
    }
    Sheet(title, text, model::close, locked = model.busy) { close ->
        when {
            model.unknown -> Unknown(model, close)
            refused != null -> SheetButtons(null, close) { Pill(stringResource(R.string.close), it, onClick = close) }
            else -> Form(model, sheet, words, app, note, close)
        }
    }
}

@Composable
private fun ColumnScope.Form(model: ActionModel, sheet: ActionModel.Sheet, words: Words, app: String, note: String?, close: () -> Unit) {
    val context = LocalContext.current
    val error = model.error
    val submit = { model.submit(connected(context)) }
    if (note != null) Text(note, color = Hq.colors.inkSecond, style = Type.body)
    val typed = (sheet.ask as? Ask.Do)?.deed?.typed
    if (typed != null) {
        Field(
            stringResource(typed),
            sheet.name,
            model::typeName,
            problem = when {
                model.checked && !sheet.nameFits -> stringResource(R.string.name_differs)
                refusalOf(error, "confirmName") != null -> stringResource(R.string.name_changed, app)
                else -> null
            },
            action = ImeAction.Next,
        ) {
            if (sheet.nameFits) androidx.compose.material3.Icon(Icons.Check, null, Modifier.padding(end = 10.dp).size(18.dp), Hq.colors.inkSecond)
        }
    }
    sheet.limits?.let { LimitFields(it, model.checked, model::typeLimits) }
    CodeField(
        model.code,
        model::typeCode,
        when {
            refusalOf(error, "totp") != null -> if ((error as HqException.Refused).status == 429) whyNotDone(error) else stringResource(R.string.action_code_wrong)
            model.checked && model.code.length < CODE_LENGTH && !model.busy -> stringResource(R.string.code_short)
            else -> null
        },
        label = stringResource(R.string.code_title),
        onDone = submit,
    )
    Problem(if (model.offline) stringResource(R.string.offline_try_again) else otherProblem(error, "totp", "confirmName"))
    SheetButtons(stringResource(R.string.cancel), close, model.busy) {
        Pill(if (model.busy) "${words.busy}…" else words.go, it, if (words.danger) Kind.Danger else Kind.Main, busy = model.busy, onClick = submit)
    }
}

/** What a business may have at most; it starts with what that is now. */
@Composable
private fun LimitFields(typed: TypedLimits, checked: Boolean, onType: (TypedLimits) -> Unit) {
    val wrong = stringResource(R.string.limit_wrong, LocalSay.current.count(TypedLimits.MOST))
    val field = @Composable { name: Int, value: String, modifier: Modifier, onChange: (String) -> Unit ->
        Field(
            stringResource(name),
            value,
            onChange,
            modifier,
            problem = wrong.takeIf { checked && TypedLimits.limitOf(value) == null },
            keyboard = KeyboardType.Number,
        )
    }
    val employees = @Composable { modifier: Modifier -> field(R.string.limit_employees, typed.employees, modifier) { onType(typed.copy(employees = it)) } }
    val branches = @Composable { modifier: Modifier -> field(R.string.limit_branches, typed.branches, modifier) { onType(typed.copy(branches = it)) } }
    if (largeText || !Hq.wide) {
        employees(Modifier)
        branches(Modifier)
    } else {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            employees(Modifier.weight(1f))
            branches(Modifier.weight(1f))
        }
    }
}

/** Neither done nor failed: the honest answer when the app stays silent. */
@Composable
private fun Unknown(model: ActionModel, close: () -> Unit) {
    val context = LocalContext.current
    Problem(if (model.offline) stringResource(R.string.offline_try_again) else null)
    SheetButtons(stringResource(R.string.close), close, model.busy) {
        Pill(stringResource(if (model.busy) R.string.trying_again else R.string.retry), it, busy = model.busy) { model.retry(connected(context)) }
    }
}

/** Every way to say no for good, with what to do about it. `null`: it can be tried again as it is. */
@Composable
private fun whyRefused(error: HqException, ask: Ask, app: String): String? {
    if (!isFinal(error) || error !is HqException.Refused) return null
    val deed = (ask as? Ask.Do)?.deed
    return when (error.status) {
        404 -> stringResource(R.string.refused_gone, app)
        409 -> stringResource(
            when {
                deed == Deed.DeleteBusiness -> R.string.refused_active
                deed == Deed.DeleteAccount -> R.string.refused_member
                deed == null -> R.string.refused_nobody
                else -> R.string.refused_changed
            },
        )
        422 -> stringResource(R.string.refused_unable, app)
        429 -> stringResource(R.string.refused_limited, app)
        else -> stringResource(R.string.refused_key, app)
    }
}
