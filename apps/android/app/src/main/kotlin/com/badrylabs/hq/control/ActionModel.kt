package com.badrylabs.hq.control

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.badrylabs.hq.api.ActionRequest
import com.badrylabs.hq.api.ErrorCode
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganizationDetail
import java.text.Normalizer
import java.util.UUID
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

/** What a sheet asks about, with all its words need, so that it does not depend on the row behind it. */
@Serializable
sealed interface Ask {
    val app: OpsAppSlug
    val action: OpsAction

    /** What has to be typed before it goes. */
    val typed: String?

    @Serializable
    data class Do(
        override val app: OpsAppSlug,
        val deed: Deed,
        val id: String,
        val who: String,
        val employees: Long = 0,
        val branches: Long = 0,
        val email: String? = null,
        /** What a business may have at most, for [Deed.Limits]. */
        val limits: OpsOrganizationDetail.Limits? = null,
    ) : Ask {
        override val action get() = deed.action(this)
        override val typed get() = who.takeIf { deed.typed != null }
    }

    @Serializable
    data class Announce(
        val title: String,
        val body: String,
        val audience: OpsAction.Audience,
        val business: String?,
        val businessName: String?,
        val people: Long,
    ) : Ask {
        override val app get() = WORKPLACE
        override val action get() = OpsAction.SendAnnouncement(title, body, audience, business)
        override val typed get() = null
    }
}

/** The two numbers of [Deed.Limits] as they are typed. */
@Serializable
data class TypedLimits(val employees: String, val branches: String) {
    /** `null` as long as one of them is not a limit. */
    val read: OpsOrganizationDetail.Limits?
        get() = OpsOrganizationDetail.Limits(limitOf(employees) ?: return null, limitOf(branches) ?: return null)

    companion object {
        /** The contract takes nothing above it. */
        const val MOST = 100_000L

        fun limitOf(typed: String): Long? = typed.toLongOrNull()?.takeIf { it in 1..MOST }

        /** Only digits, and no more of them than the largest limit has. */
        fun digits(typed: String) = typed.filter { it in '0'..'9' }.take(6)
    }
}

private fun plain(name: String) = Normalizer.normalize(name, Normalizer.Form.NFC).trim()

/**
 * The one way to every action on an app. All tries of the same request carry the same key, so the
 * app does it once at most. The sheet with its key, and a request that has no answer yet, are in the
 * saved state: turning the phone or a new process goes on where it was.
 */
class ActionModel(private val control: Control, private val saved: SavedStateHandle) : ViewModel() {
    @Serializable
    data class Sheet(
        val ask: Ask,
        val key: String,
        val name: String = "",
        val limits: TypedLimits? = null,
        /** What was sent, for as long as nobody knows how it ended. */
        val sent: ActionRequest? = null,
        /** A try with this key may have been carried out, whatever a later one was told. */
        val unsure: Boolean = sent != null,
    ) {
        val nameFits get() = ask.typed.let { it == null || plain(it) == plain(name) }

        /** What goes out; `null` while a limit is not a number that can be one. */
        val action: OpsAction? get() = if (limits == null) ask.action else limits.read?.let { (ask as Ask.Do).copy(limits = it).action }
    }

    class Done(val ask: Ask, val recipients: Long?)

    private var opened by mutableStateOf(saved.get<String>(SHEET)?.let { runCatching { HqJson.decodeFromString<Sheet>(it) }.getOrNull() })
    val sheet get() = opened

    /** Not saved: after a new process it is too old anyway. */
    var code by mutableStateOf("")
        private set
    var busy by mutableStateOf(false)
        private set

    /** The last try ended without an answer, or the process did before one came. */
    var unknown by mutableStateOf(opened?.sent != null)
        private set
    var error by mutableStateOf<HqException?>(null)
        private set

    /** Known not to have left the phone, so it is not [unknown]. */
    var offline by mutableStateOf(false)
        private set

    /** The owner tried to send, so what is missing is said. */
    var checked by mutableStateOf(false)
        private set
    var done by mutableStateOf<Done?>(null)
        private set

    /** Hears the key while an answer is missing, and null once it is known that nothing is open. */
    var onKey: (Ask, String?) -> Unit = { _, _ -> }

    private fun put(sheet: Sheet?) {
        opened = sheet
        saved[SHEET] = sheet?.let { HqJson.encodeToString(it) }
    }

    /** [earlierKey] is that of the same request when nobody knows how that one ended. */
    fun open(ask: Ask, earlierKey: String? = null) {
        if (busy) return
        clean()
        // It starts with the limits of now.
        val limits = (ask as? Ask.Do)?.limits?.let { TypedLimits(it.employees.toString(), it.branches.toString()) }
        put(Sheet(ask, earlierKey ?: UUID.randomUUID().toString(), limits = limits, unsure = earlierKey != null))
    }

    fun close() {
        if (busy) return
        put(null)
        clean()
    }

    private fun clean() {
        code = ""
        error = null
        unknown = false
        edited()
    }

    private fun edited() {
        error = null
        offline = false
        checked = false
    }

    fun typeName(text: String) {
        val sheet = opened ?: return
        if (busy) return
        put(sheet.copy(name = text))
        edited()
    }

    fun typeLimits(typed: TypedLimits) {
        val sheet = opened ?: return
        if (busy || sheet.limits == null) return
        val limits = TypedLimits(TypedLimits.digits(typed.employees), TypedLimits.digits(typed.branches))
        // Other numbers are another request. The one without an answer may still be carried out: these replace it.
        put(if (sheet.unsure && limits != sheet.limits) sheet.copy(limits = limits, key = UUID.randomUUID().toString(), unsure = false) else sheet.copy(limits = limits))
        edited()
    }

    fun typeCode(text: String) {
        if (busy) return
        code = text
        edited()
    }

    fun told() {
        done = null
    }

    fun submit(online: Boolean) {
        val sheet = opened ?: return
        if (busy) return
        checked = true
        val action = sheet.action
        if (action == null || !sheet.nameFits || code.length < CODE) return
        send(sheet, ActionRequest(action, code, sheet.name.takeIf { sheet.ask.typed != null }), online)
    }

    /** The same key and the same body as before. */
    fun retry(online: Boolean) {
        val sheet = opened ?: return
        send(sheet, sheet.sent ?: return, online)
    }

    private fun send(sheet: Sheet, request: ActionRequest, online: Boolean) {
        if (busy) return
        offline = !online
        if (!online) return
        busy = true
        // Before it leaves: the process may end while the app is still working on it.
        put(sheet.copy(sent = request))
        onKey(sheet.ask, sheet.key)
        viewModelScope.launch {
            try {
                val result = control.run(sheet.ask.app, request, sheet.key)
                onKey(sheet.ask, null)
                put(null)
                clean()
                done = Done(sheet.ask, result.recipients)
            } catch (e: HqException) {
                error = e
                unknown = isUnknown(e)
                if (unknown) {
                    put(sheet.copy(sent = request, unsure = true))
                } else {
                    put(sheet.copy(sent = null))
                    // An earlier try without an answer stays open behind a refused code.
                    if (isFinal(e) || !sheet.unsure) onKey(sheet.ask, null)
                    // A code works once, right or wrong.
                    if (e is HqException.Refused && e.field == "totp") code = ""
                }
            } finally {
                busy = false
            }
        }
    }

    private companion object {
        const val SHEET = "sheet"
        const val CODE = 6
    }
}

/** The app said no for good, so the same request cannot go again. */
fun isFinal(error: HqException): Boolean = error is HqException.Refused && !isUnknown(error) && when (error.status) {
    404, 409, 422 -> true
    // With a time it is hq that counts the codes, and the same request may go again.
    429 -> (error.retryAfterSeconds ?: 0) == 0
    403 -> error.code == ErrorCode.forbidden
    else -> false
}
