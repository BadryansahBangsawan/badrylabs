package com.badrylabs.hq.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R

const val CODE_LENGTH = 6

/** One input of a form with what is wrong with it. */
@Composable
fun Field(
    /** What TalkBack says, and what stands above the field unless [showLabel] is off. */
    label: String,
    value: String,
    onChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    problem: String? = null,
    showLabel: Boolean = true,
    hint: String = "",
    content: ContentType? = null,
    keyboard: KeyboardType = KeyboardType.Text,
    action: ImeAction = ImeAction.Next,
    onAction: (() -> Unit)? = null,
    hidden: Boolean = false,
    prose: Boolean = false,
    /** The room for a longer text; one line scrolls sideways. */
    lines: Int = 1,
    end: (@Composable () -> Unit)? = null,
) {
    val c = Hq.colors
    val source = remember { MutableInteractionSource() }
    val focused by source.collectIsFocusedAsState()
    Column(modifier) {
        if (showLabel) Label(label)
        BasicTextField(
            value,
            onChange,
            Modifier.fillMaxWidth().semantics {
                contentDescription = label
                if (content != null) contentType = content
                if (problem != null) error(problem)
            },
            textStyle = Type.body.copy(color = c.ink),
            singleLine = lines == 1,
            minLines = lines,
            interactionSource = source,
            cursorBrush = SolidColor(c.ink),
            visualTransformation = if (hidden) PasswordVisualTransformation() else VisualTransformation.None,
            keyboardOptions = KeyboardOptions(
                capitalization = if (prose) KeyboardCapitalization.Sentences else KeyboardCapitalization.None,
                autoCorrectEnabled = prose,
                keyboardType = keyboard,
                imeAction = action,
            ),
            keyboardActions = if (onAction == null) KeyboardActions.Default else KeyboardActions { onAction() },
        ) { input ->
            Row(
                Modifier
                    .background(c.soft, RoundedCornerShape(20.dp))
                    .border(2.dp, if (problem != null) c.danger else if (focused) c.ink else Color.Transparent, RoundedCornerShape(20.dp))
                    .heightIn(min = 56.dp)
                    .padding(start = 16.dp, end = if (end == null) 16.dp else 6.dp)
                    .padding(vertical = if (lines == 1) 0.dp else 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.weight(1f)) {
                    if (value.isEmpty()) {
                        Text(hint, Modifier.semantics { hideFromAccessibility() }, c.inkSecond, style = Type.body, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    input()
                }
                end?.invoke()
            }
        }
        Problem(problem)
    }
}

/** The name of a field is said by the field itself. */
@Composable
fun Label(text: String) = Text(text, Modifier.padding(bottom = 8.dp).semantics { hideFromAccessibility() }, style = Type.secondStrong)

@Composable
fun PasswordField(
    label: String,
    value: String,
    onChange: (String) -> Unit,
    problem: String?,
    new: Boolean = false,
    action: ImeAction = ImeAction.Next,
    onAction: (() -> Unit)? = null,
) {
    var visible by remember { mutableStateOf(false) }
    Field(
        label,
        value,
        onChange,
        problem = problem,
        content = if (new) ContentType.NewPassword else ContentType.Password,
        keyboard = KeyboardType.Password,
        action = action,
        onAction = onAction,
        hidden = !visible,
    ) {
        val name = stringResource(if (visible) R.string.hide_password else R.string.show_password)
        Box(
            Modifier
                .size(48.dp)
                .clip(RoundedCornerShape(14.dp))
                .clickable(role = Role.Button) { visible = !visible }
                .semantics { contentDescription = name },
            Alignment.Center,
        ) { Icon(if (visible) Icons.EyeOff else Icons.Eye, null, Modifier.size(18.dp), Hq.colors.inkSecond) }
    }
}

/** Six boxes drawn by one real field, so pasting and filling in from the phone just work. */
@Composable
fun CodeField(
    value: String,
    onChange: (String) -> Unit,
    problem: String?,
    modifier: Modifier = Modifier,
    label: String? = null,
    onDone: () -> Unit,
) {
    val c = Hq.colors
    val name = stringResource(R.string.code_name)
    val source = remember { MutableInteractionSource() }
    val focused by source.collectIsFocusedAsState()
    Column(modifier) {
        if (label != null) Label(label)
        BasicTextField(
            // Typing and backspace always work at the end, where the marked box is.
            TextFieldValue(value, TextRange(value.length)),
            { typed ->
                // Pasted codes come as "407 123" or "407-123".
                val code = typed.text.filter { it in '0'..'9' }.take(CODE_LENGTH)
                if (code != value) onChange(code)
            },
            Modifier.fillMaxWidth().semantics {
                contentDescription = name
                contentType = ContentType.SmsOtpCode
                if (problem != null) error(problem)
            },
            textStyle = TextStyle(color = Color.Transparent),
            singleLine = true,
            interactionSource = source,
            cursorBrush = SolidColor(Color.Transparent),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions { onDone() },
        ) { input ->
            Box {
                Box(Modifier.matchParentSize()) { input() }
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    for (index in 0 until CODE_LENGTH) {
                        val next = focused && index == minOf(value.length, CODE_LENGTH - 1)
                        val edge = if (next) c.ink else if (problem != null) c.danger else Color.Transparent
                        Box(
                            Modifier
                                .weight(1f)
                                .background(c.soft, RoundedCornerShape(18.dp))
                                .border(2.dp, edge, RoundedCornerShape(18.dp))
                                .heightIn(min = 56.dp),
                            Alignment.Center,
                        ) {
                            Text(value.getOrNull(index)?.toString().orEmpty(), Modifier.semantics { hideFromAccessibility() }, style = Digit, textAlign = TextAlign.Center)
                        }
                    }
                }
            }
        }
        Problem(problem)
    }
}

private val Digit = Type.big.copy(fontSize = Type.big.fontSize * 1.1f)
