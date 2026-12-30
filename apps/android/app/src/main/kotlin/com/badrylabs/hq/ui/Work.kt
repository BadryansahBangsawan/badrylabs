package com.badrylabs.hq.ui

import android.content.res.Resources
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.badrylabs.hq.R
import com.badrylabs.hq.api.Contacts
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.Notifications
import com.badrylabs.hq.api.Settings
import com.badrylabs.hq.api.SettingsInput
import com.badrylabs.hq.api.Site
import com.badrylabs.hq.api.SiteDraft
import com.badrylabs.hq.api.SiteSnapshot
import com.badrylabs.hq.api.StoriesPage
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.api.StoryState
import com.badrylabs.hq.data.Repository
import com.badrylabs.hq.data.Screen
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.auth.SignIn
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * What the owner changes. It outlives the screen it was started from: a story that is archived
 * closes its panel at once, and the answer still arrives.
 */
class Work(
    private val api: HqApi,
    private val repository: Repository,
    private val signIn: SignIn,
    private val words: () -> Resources,
) : ViewModel() {
    // The session

    /** What the sign-in screen has to say about how the last session ended. */
    val farewell = MutableStateFlow<Int?>(null)

    /** The owner is leaving, so the end of the session needs no explanation. */
    private var leaving = false

    /** Whether the session that just ended was ended by the owner here. Asking clears it. */
    fun left(): Boolean = leaving.also { leaving = false }

    fun leave() {
        if (leaving) return
        leaving = true
        viewModelScope.launch {
            if (!signIn.signOut()) farewell.value = R.string.still_on_server
        }
    }

    /** Every device, this one too. */
    suspend fun leaveEverywhere() = outlive {
        leaving = true
        try {
            api.signOutAll()
        } catch (e: HqException) {
            // Still signed in.
            leaving = false
            throw e
        }
        signIn.signOut()
    }

    /** What a new authenticator is made of, while the owner is in the app that takes it. */
    sealed interface Renewal {
        class Key(val totpUri: String) : Renewal
        class Codes(val codes: List<String>) : Renewal
    }

    /** Kept in memory only: a key and recovery codes never reach the disk. */
    val renewal = MutableStateFlow<Renewal?>(null)

    /** Runs to its end even when the phone is turned meanwhile. */
    fun run(block: suspend () -> Unit) {
        viewModelScope.launch { block() }
    }

    suspend fun security(change: (Settings.Security) -> Settings.Security) = runCatching {
        repository.change(Screens.settings) { it.copy(security = it.security?.let(change)) }
    }

    private val shown = MutableStateFlow<Notice?>(null)
    val notice = shown.asStateFlow()

    fun closeNotice() {
        shown.value = null
    }

    fun tell(text: String) {
        shown.value = Notice(text)
    }

    private fun say(text: Int, failed: Boolean = false, undo: (() -> Unit)? = null) {
        shown.value = Notice(words().getString(text), failed, undo)
    }

    /** Runs on even when the screen that asked is gone; that screen still gets the outcome. */
    private suspend fun <T> outlive(block: suspend CoroutineScope.() -> T): T = viewModelScope.async(kotlinx.coroutines.SupervisorJob(viewModelScope.coroutineContext[kotlinx.coroutines.Job]), block = block).await()

    // Settings

    /** Each save sends all settings, so two at once could undo each other. */
    private val settingsTurn = Mutex()
    private val waiting = MutableStateFlow(0)

    /** Leaving in the middle of a save would lose it. */
    val saving = waiting.asStateFlow()

    /** Shows a choice at once and sends it after the ones before it. When that fails it goes back. */
    suspend fun save(change: (SettingsInput) -> SettingsInput, undo: (now: SettingsInput, before: SettingsInput) -> SettingsInput): HqException? = outlive {
        val before = repository.stored(Screens.settings)?.value?.input() ?: return@outlive null
        waiting.update { it + 1 }
        try {
            repository.change(Screens.settings) { it.with(change(it.input())) }
            settingsTurn.withLock {
                val now = repository.stored(Screens.settings)?.value ?: return@withLock null
                val saved = api.saveSettings(now.input())
                // A later choice may be waiting for its turn already.
                if (waiting.value == 1) repository.put(Screens.settings, saved)
                null
            }
        } catch (e: HqException) {
            runCatching { repository.change(Screens.settings) { it.with(undo(it.input(), before)) } }
            e
        } finally {
            waiting.update { it - 1 }
        }
    }

    suspend fun saveNotifications(change: (Notifications) -> Notifications, undo: (now: Notifications, before: Notifications) -> Notifications) =
        save({ it.copy(notifications = change(it.notifications)) }, { now, before -> now.copy(notifications = undo(now.notifications, before.notifications)) })

    suspend fun saveContacts(change: (Contacts) -> Contacts, undo: (now: Contacts, before: Contacts) -> Contacts) =
        save({ it.copy(contacts = change(it.contacts)) }, { now, before -> now.copy(contacts = undo(now.contacts, before.contacts)) })

    // The site

    private val siteTurn = Mutex()

    /** Saves an order; `false` when it did not arrive. */
    suspend fun saveOrder(draft: SiteDraft): Boolean = outlive {
        try {
            siteTurn.withLock { repository.put(Screens.site, api.saveSite(draft)) }
            true
        } catch (_: HqException) {
            say(R.string.order_not_saved, failed = true)
            false
        }
    }

    /** Saves [draft] first when it is not on the server yet, then publishes what the server has. */
    suspend fun publish(draft: SiteDraft?): SiteSnapshot = outlive {
        siteTurn.withLock {
            if (draft != null) repository.put(Screens.site, api.saveSite(draft))
            val snapshot = api.publishSite()
            repository.change(Screens.site) { it.after(snapshot, hasChanges = false) }
            snapshot
        }
    }

    suspend fun revert(): SiteSnapshot = outlive {
        siteTurn.withLock {
            val snapshot = api.revertSite()
            repository.change(Screens.site) { it.after(snapshot, hasChanges = !sameToVisitors(it.draft, snapshot)) }
            snapshot
        }
    }

    // Stories

    /** The list on screen, so that it follows a change. */
    @Volatile var storyList: Screen<StoriesPage> = Screens.stories()

    /** Shows the new state at once; the list is asked again only when a story moves out of it. */
    suspend fun setState(story: Story, state: StoryState): Boolean = outlive {
        val moves = state == StoryState.archived || story.state == StoryState.archived
        try {
            show(story.copy(state = state), story.state)
            repository.put(Screens.story(story.id), api.updateStory(story.id, state))
            if (moves) runCatching { repository.refresh(storyList) }
            true
        } catch (_: HqException) {
            runCatching {
                show(story, state)
                repository.refresh(storyList)
            }
            false
        }
    }

    private suspend fun show(story: Story, was: StoryState) {
        val list = storyList
        val fresh = { state: StoryState -> if (state == StoryState.NEW) 1 else 0 }
        repository.change(Screens.story(story.id)) { story }
        repository.change(list) { page ->
            page.copy(
                items = page.items.map { if (it.id == story.id) story else it },
                newCount = (page.newCount + fresh(story.state) - fresh(was)).coerceAtLeast(0),
            )
        }
    }

    /** Out of the archive or into it, with the way back. */
    suspend fun archive(story: Story) {
        val archived = story.state == StoryState.archived
        val next = if (archived) StoryState.read else StoryState.archived
        if (!setState(story, next)) return say(R.string.story_not_saved, failed = true)
        say(if (archived) R.string.story_moved_back else R.string.story_moved_archive) {
            viewModelScope.launchQuietly {
                if (!setState(story.copy(state = next), story.state)) say(R.string.undo_failed, failed = true)
            }
        }
    }

    fun archiveSoon(story: Story) = viewModelScope.launchQuietly { archive(story) }

    fun setStateSoon(story: Story, state: StoryState) = viewModelScope.launchQuietly {
        if (!setState(story, state)) say(R.string.status_not_saved, failed = true)
    }

    suspend fun delete(story: Story): Boolean = outlive {
        try {
            api.deleteStory(story.id)
            runCatching { repository.refresh(storyList) }
            say(R.string.story_deleted)
            true
        } catch (_: HqException) {
            false
        }
    }
}

private fun CoroutineScope.launchQuietly(block: suspend () -> Unit) {
    launch { block() }
}

fun Settings.input() = SettingsInput(notifications, contacts)

private fun Settings.with(input: SettingsInput) = copy(notifications = input.notifications, contacts = input.contacts)

private fun Site.after(snapshot: SiteSnapshot, hasChanges: Boolean) = copy(
    published = snapshot,
    // Publishing the same content twice makes no new version.
    previousVersion = published?.version?.takeIf { it != snapshot.version } ?: previousVersion,
    hasChanges = hasChanges,
)

/** `null` clears: a failed change takes back only what it changed, not a newer choice. */
fun <T> undone(now: T, sent: T, before: T): T = if (now == sent) before else now

/** What an attempt started does not end with the screen. */
@Composable
fun rememberAttempt(work: Work): Attempt = remember(work) { Attempt(work::run) }
