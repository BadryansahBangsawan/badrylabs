package com.badrylabs.hq.update

import android.content.Intent
import com.badrylabs.hq.api.AndroidRelease
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import java.io.File
import java.security.MessageDigest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.getAndUpdate
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class UpdateState(
    /** `versionCode` of this build. */
    val installed: Long,
    /** The version to go to; `null` when this is the newest one, or nobody could say. */
    val next: AndroidRelease? = null,
    /** hq no longer serves this build. */
    val tooOld: Boolean = false,
    val checking: Boolean = false,
    /** When hq last said which version is the newest. */
    val checkedAt: Long? = null,
    /** Why it could not say so the last time it was asked. */
    val checkError: HqException? = null,
    val step: Step = Step.Idle,
)

/** What happens after `Pasang`. */
sealed interface Step {
    val running get() = this !is Idle && this !is Failed

    data object Idle : Step
    data class Loading(val done: Long) : Step

    /** The phone has the file. It closes the app when it is done. */
    data object Installing : Step

    /** The phone wants a yes of the owner: [question] opens its own screen. */
    class Asking(val question: Intent) : Step {
        /** Opened once by itself; after that only by a tap. */
        var opened = false
    }
    data class Failed(val trouble: Trouble, val error: HqException? = null) : Step
}

enum class Trouble {
    /** See the error beside it. What was loaded stays, and the next try goes on from there. */
    NoAnswer,

    /** hq has nothing newer than this build. */
    NothingNew,
    NoRoom,

    /** Not the file that hq described, or not a build of this app by the same maker. */
    Damaged,

    /** The phone may not install from this app yet. */
    NotAllowed,

    /** The owner said no to the question of the phone. */
    Declined,

    /** The phone or its maker does not let this file in. */
    Blocked,
    Failed,
}

/** The phone, as far as an update needs it. */
interface Installer {
    /** Whether the owner lets this app install its own versions. */
    fun allowed(): Boolean

    /** Whether [file] is this app, by the same maker, in that version. */
    fun accepts(file: File, versionCode: Long): Boolean

    /** Returns why it did not work; after a success the app is closed before anybody hears it. */
    suspend fun install(file: File, onQuestion: (Intent) -> Unit): Trouble?
}

/** Finds the next version of the app, loads it, and hands it to the phone. */
class Updater(
    installed: Long,
    private val folder: File,
    private val api: () -> HqApi,
    private val phone: Installer,
    private val scope: CoroutineScope,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private val current = MutableStateFlow(UpdateState(installed))
    val state = current.asStateFlow()

    /** An answer that this build is too old, on any call. */
    fun refusedByServer() = current.update { it.copy(tooOld = true) }

    suspend fun check() {
        // Looking again also puts away how the last try ended.
        current.update { it.copy(checking = true, step = if (it.step is Step.Failed) Step.Idle else it.step) }
        try {
            val answer = api().androidRelease()
            current.update { was ->
                val next = answer.newest?.takeIf { it.versionCode > was.installed }
                was.copy(next = next, tooOld = was.installed < answer.minimum, checkedAt = now(), checkError = null)
            }
            // A newer one can come out while this one is on its way to the phone.
            if (!state.value.step.running) tidy()
        } catch (e: HqException) {
            current.update { it.copy(checkError = e) }
        } finally {
            current.update { it.copy(checking = false) }
        }
    }

    /** Loads and installs the next version. A second tap changes nothing while the first one runs. */
    fun start() {
        val before = current.getAndUpdate { if (it.step.running) it else it.copy(step = Step.Loading(0)) }
        if (before.step.running) return
        scope.launch {
            val end = try {
                run()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Whatever the phone comes up with, the version that is here goes on.
                Step.Failed(Trouble.Failed)
            }
            step(end ?: Step.Idle)
        }
    }

    fun startIfAllowed() {
        if (phone.allowed()) start()
    }

    private fun step(step: Step) = current.update { it.copy(step = step) }

    private suspend fun run(): Step.Failed? {
        if (state.value.next == null) check()
        val next = state.value.next
            ?: return state.value.checkError?.let { Step.Failed(Trouble.NoAnswer, it) } ?: Step.Failed(Trouble.NothingNew)
        if (!phone.allowed()) return Step.Failed(Trouble.NotAllowed)
        val file = fileOf(next)
        load(next, file)?.let { return it }
        val good = withContext(Dispatchers.IO) { file.length() == next.size && sha256(file) == next.sha256 && phone.accepts(file, next.versionCode) }
        if (!good) {
            // Another try starts from nothing.
            file.delete()
            return Step.Failed(Trouble.Damaged)
        }
        step(Step.Installing)
        return phone.install(file) { step(Step.Asking(it)) }?.let(Step::Failed)
    }

    private suspend fun load(next: AndroidRelease, file: File): Step.Failed? {
        folder.mkdirs()
        // The phone copies the file before it installs it.
        if (folder.usableSpace < next.size * 3) return Step.Failed(Trouble.NoRoom)
        var inVain = 0
        while (file.length() < next.size) {
            val before = file.length()
            try {
                api().downloadAndroid(next.versionCode, file) { step(Step.Loading(it)) }
                if (file.length() < next.size) return Step.Failed(Trouble.Damaged)
            } catch (e: HqException) {
                // A connection that breaks goes on by itself, for as long as something still comes.
                // One try may bring nothing: the connection from before can be dead already.
                inVain = if (file.length() > before) 0 else inVain + 1
                if (e !is HqException.Unreachable || inVain == 2) return Step.Failed(Trouble.NoAnswer, e)
            }
        }
        return null
    }

    private fun fileOf(release: AndroidRelease) = File(folder, "${release.versionCode}.apk")

    /** Only the file of the next version is worth its place. */
    private suspend fun tidy() = withContext(Dispatchers.IO) {
        val keep = state.value.next?.let { fileOf(it).name }
        folder.listFiles()?.filter { it.name != keep }?.forEach(File::delete)
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
