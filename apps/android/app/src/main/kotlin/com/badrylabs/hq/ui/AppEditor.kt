package com.badrylabs.hq.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.Site
import com.badrylabs.hq.api.SiteApp
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.nav.Destination

/** `ubah-aplikasi-di-situs`: status, words and link of one app. Nothing is saved before Terbitkan. */
@Composable
fun AppEditor(to: Destination.EditApp, work: Work) {
    val nav = LocalNav.current
    val screen = live(LocalHq.current.repository, Screens.site)
    val (stored, refreshing, error) = screen.now()
    val app = stored?.value?.draft?.apps?.find { it.slug == to.slug }
    if (stored != null && app != null) return Editor(stored.value, app, work) { nav.close(to) }
    PanelHead(to.slug.title, { nav.close(to) }) { AppHead(to.slug) }
    Column(Modifier.verticalScroll(rememberScrollState()).panelRoom()) {
        if (refreshing || error == null) {
            Column(Modifier.padding(top = 22.dp), Arrangement.spacedBy(22.dp)) {
                Bone(Modifier.fillMaxWidth().aspectRatio(1.6f), 24.dp)
                repeat(3) { Bone(Modifier.fillMaxWidth().aspectRatio(6f), 20.dp) }
            }
        } else {
            LoadFailed(whyNothingCame(error), screen::again)
        }
    }
}

@Composable
private fun AppHead(slug: AppSlug) = Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
    AppLogo(slug, 40.dp, 11.dp)
    Text(slug.title, Modifier.semantics { heading() }, style = Type.big.copy(fontSize = Type.big.fontSize * 1.1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
}

/** The section of the site in the approved drawings. */
private fun previewOf(slug: AppSlug) = when (slug) {
    AppSlug.catatkerja -> R.drawable.situs_catatkerja
    AppSlug.catatsaldo -> R.drawable.situs_catatsaldo
    AppSlug.catatberkas -> R.drawable.situs_catatberkas
    AppSlug.pairdraw -> R.drawable.situs_pairdraw
    AppSlug.awet -> R.drawable.situs_awet
}

private val FormSaver: Saver<SiteForm, Any> = listSaver(
    { listOf(it.status.name, it.titleId, it.titleEn, it.buttonId, it.buttonEn, it.link) },
    { SiteForm(SiteApp.Status.valueOf(it[0]), it[1], it[2], it[3], it[4], it[5]) },
)

@Composable
private fun Editor(site: Site, app: SiteApp, work: Work, onClose: () -> Unit) {
    val before = remember { SiteForm.of(app) }
    var form by rememberSaveable(stateSaver = FormSaver) { mutableStateOf(before) }
    var checked by rememberSaveable { mutableStateOf(false) }
    var leaving by rememberSaveable { mutableStateOf(false) }
    var publishing by rememberSaveable { mutableStateOf(false) }
    var published by rememberSaveable { mutableStateOf(false) }

    val draft = form.into(site.draft, app.slug)
    val dirty = form != SiteForm.of(app)
    val nothing = !dirty && pendingChanges(draft, site.published, site.hasChanges).isEmpty()
    fun leave() = if (dirty) leaving = true else onClose()
    fun submit() {
        checked = true
        if (form.isFine) publishing = true
    }
    BackHandler(dirty) { leaving = true }

    PanelHead(app.slug.title, ::leave) { AppHead(app.slug) }
    Column(Modifier.verticalScroll(rememberScrollState()).panelRoom().padding(top = if (Hq.wide) 22.dp else 18.dp), Arrangement.spacedBy(22.dp)) {
        Image(
            painterResource(previewOf(app.slug)),
            stringResource(R.string.preview_of, app.slug.title),
            Modifier.fillMaxWidth().aspectRatio(1.6f).clip(RoundedCornerShape(24.dp)),
            contentScale = ContentScale.Crop,
        )
        Group(stringResource(R.string.title)) {
            Words(R.string.title_id, "ID", form.titleId, checked, R.string.title_id_missing) { form = form.copy(titleId = it) }
            Words(R.string.title_en, "EN", form.titleEn, checked, R.string.title_en_missing) { form = form.copy(titleEn = it) }
        }
        Group(stringResource(R.string.status)) {
            Segments(SiteApp.Status.entries.map { it to nameOf(it) }, form.status, { form = form.copy(status = it) })
        }
        Group(stringResource(R.string.button)) {
            Words(R.string.button_id, "ID", form.buttonId, checked, R.string.button_id_missing) { form = form.copy(buttonId = it) }
            Words(R.string.button_en, "EN", form.buttonEn, checked, R.string.button_en_missing) { form = form.copy(buttonEn = it) }
        }
        Group(stringResource(R.string.link)) {
            Field(
                stringResource(R.string.link), form.link, { form = form.copy(link = it) },
                problem = when (form.faultOfLink.takeIf { checked }) {
                    SiteForm.Fault.NotHttps -> stringResource(R.string.link_https)
                    null -> null
                    else -> stringResource(R.string.link_incomplete)
                },
                showLabel = false,
                hint = stringResource(R.string.link_hint),
                keyboard = KeyboardType.Uri,
                action = ImeAction.Done,
            ) { Icon(Icons.Link, null, Modifier.padding(end = 12.dp).size(18.dp), Hq.colors.inkSecond) }
        }
        SheetButtons(if (Hq.wide) stringResource(R.string.cancel) else null, ::leave) {
            Pill(stringResource(if (nothing) R.string.no_changes else R.string.publish), it, enabled = !nothing, onClick = ::submit)
        }
    }
    if (leaving) {
        Question(
            title = stringResource(R.string.discard_question),
            text = stringResource(R.string.discard_text, app.slug.title),
            go = stringResource(R.string.discard),
            onGo = onClose,
            onStay = { leaving = false },
            stay = stringResource(R.string.keep_editing),
            danger = true,
        )
    }
    if (publishing) {
        PublishSheet(site, draft, work, onPublished = { published = true }) {
            publishing = false
            if (published) onClose()
        }
    }
}

@Composable
private fun Group(label: String, content: @Composable () -> Unit) = Column {
    Text(label, Modifier.padding(bottom = 8.dp).semantics { hideFromAccessibility() }, style = Type.secondStrong)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
}

@Composable
private fun Words(label: Int, language: String, value: String, checked: Boolean, missing: Int, onChange: (String) -> Unit) = Field(
    stringResource(label), value, onChange,
    problem = when (if (checked) SiteForm.faultOf(value) else null) {
        null -> null
        SiteForm.Fault.TooLong -> stringResource(R.string.too_long, TEXT_MAX, value.trim().length)
        else -> stringResource(missing)
    },
    showLabel = false,
    prose = true,
) { Text(language, Modifier.padding(start = 10.dp, end = 12.dp).semantics { hideFromAccessibility() }, Hq.colors.inkSecond, style = Type.second) }
