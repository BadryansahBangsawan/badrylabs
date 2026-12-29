package com.badrylabs.hq.ui

import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.SiteApp
import com.badrylabs.hq.api.SiteDraft
import com.badrylabs.hq.api.SiteSnapshot
import com.badrylabs.hq.api.Story
import java.net.URI
import java.net.URLEncoder

/** What visitors will see differently after publishing. */
data class SiteChange(
    /** `null`: the change is about the list, not about one app. */
    val app: AppSlug?,
    val what: What,
    val to: String = "",
    val from: SiteApp.Status? = null,
    val status: SiteApp.Status? = null,
) {
    enum class What { Apps, NewApp, Status, Title, TitleEn, Button, ButtonEn, Link, Order, Contacts }
}

fun inOrder(apps: List<SiteApp>) = apps.sortedBy { it.order }

fun changesOf(draft: SiteDraft, published: SiteSnapshot?): List<SiteChange> {
    val now = inOrder(draft.apps)
    fun names(apps: List<SiteApp>) = apps.joinToString { it.slug.title }
    if (published == null) return if (now.isEmpty()) emptyList() else listOf(SiteChange(null, SiteChange.What.Apps, names(now)))
    val before = published.apps.associateBy { it.slug }
    return buildList {
        for (app in now) {
            val old = before[app.slug]
            if (old == null) {
                add(SiteChange(app.slug, SiteChange.What.NewApp, status = app.status))
                continue
            }
            if (app.status != old.status) add(SiteChange(app.slug, SiteChange.What.Status, from = old.status, status = app.status))
            if (app.title.id != old.title.id) add(SiteChange(app.slug, SiteChange.What.Title, app.title.id))
            if (app.title.en != old.title.en) add(SiteChange(app.slug, SiteChange.What.TitleEn, app.title.en))
            if (app.button.id != old.button.id) add(SiteChange(app.slug, SiteChange.What.Button, app.button.id))
            if (app.button.en != old.button.en) add(SiteChange(app.slug, SiteChange.What.ButtonEn, app.button.en))
            if (app.link != old.link) add(SiteChange(app.slug, SiteChange.What.Link, app.link.orEmpty()))
        }
        if (now.map { it.slug } != inOrder(published.apps).map { it.slug }) add(SiteChange(null, SiteChange.What.Order, names(now)))
    }
}

fun sameToVisitors(draft: SiteDraft, published: SiteSnapshot) = changesOf(draft, published).isEmpty()

/** The contacts of Pengaturan are published too, but only the server can compare them. */
fun pendingChanges(draft: SiteDraft, published: SiteSnapshot?, hasChanges: Boolean): List<SiteChange> =
    changesOf(draft, published).ifEmpty { if (hasChanges) listOf(SiteChange(null, SiteChange.What.Contacts)) else emptyList() }

fun <T> List<T>.moved(from: Int, to: Int): List<T> = toMutableList().apply { add(to, removeAt(from)) }

/** The limit of the contract. */
const val TEXT_MAX = 120

data class SiteForm(
    val status: SiteApp.Status,
    val titleId: String,
    val titleEn: String,
    val buttonId: String,
    val buttonEn: String,
    val link: String,
) {
    enum class Fault { Missing, TooLong, NotHttps, Incomplete }

    val faultOfLink: Fault?
        get() {
            val typed = link.trim()
            return when {
                typed.isEmpty() -> null
                !typed.startsWith("https://") -> Fault.NotHttps
                runCatching { URI(typed).host }.getOrNull().isNullOrEmpty() -> Fault.Incomplete
                else -> null
            }
        }

    val isFine get() = listOf(titleId, titleEn, buttonId, buttonEn).all { faultOf(it) == null } && faultOfLink == null

    /** The whole draft with one app as this form has it. */
    fun into(draft: SiteDraft, slug: AppSlug) = SiteDraft(
        draft.apps.map { app ->
            if (app.slug != slug) app else {
                app.copy(
                    status = status,
                    title = SiteApp.Text(titleId.trim(), titleEn.trim()),
                    button = SiteApp.Text(buttonId.trim(), buttonEn.trim()),
                    link = link.trim().ifEmpty { null },
                )
            }
        },
    )

    companion object {
        fun of(app: SiteApp) = SiteForm(app.status, app.title.id, app.title.en, app.button.id, app.button.en, app.link.orEmpty())

        fun faultOf(text: String): Fault? = when (text.trim().length) {
            0 -> Fault.Missing
            in 1..TEXT_MAX -> null
            else -> Fault.TooLong
        }
    }
}

class AnswerLink(val byMail: Boolean, val address: String)

/** Digits the way `wa.me` takes them: country code first. A number without one is Indonesian. */
private fun whatsappNumber(contact: String): String {
    val digits = contact.filter { it in '0'..'9' }
    return when {
        contact.trim().startsWith("+") -> digits
        digits.startsWith("0") -> "62${digits.drop(1)}"
        digits.startsWith("8") -> "62$digits"
        else -> digits
    }
}

/**
 * Opens WhatsApp or mail with a greeting; sending stays with the owner. A visitor typed the
 * contact, so every part of it is encoded and nothing can be added to the address.
 */
fun answerLink(story: Story, greeting: String, subject: String): AnswerLink? {
    fun part(text: String) = URLEncoder.encode(text, "UTF-8").replace("+", "%20")
    val text = part("$greeting\n\n")
    val contact = story.contact
    return when {
        Regex("""[^\s@]+@[^\s@]+""").matches(contact) ->
            AnswerLink(true, "mailto:${contact.split('@').joinToString("@", transform = ::part)}?subject=${part(subject)}&body=$text")
        Regex("""\+?[0-9][0-9 -]{7,18}""").matches(contact) ->
            AnswerLink(false, "https://wa.me/${whatsappNumber(contact)}?text=$text")
        else -> null
    }
}
