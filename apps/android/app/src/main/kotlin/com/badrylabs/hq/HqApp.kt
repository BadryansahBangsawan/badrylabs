package com.badrylabs.hq

import android.app.Application
import android.content.res.Configuration
import android.os.Build
import com.badrylabs.hq.api.ClientInfo
import com.badrylabs.hq.api.Connections
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.auth.SessionStore
import com.badrylabs.hq.auth.SignIn
import com.badrylabs.hq.auth.TokenCipher
import com.badrylabs.hq.auth.keystoreKey
import com.badrylabs.hq.control.Control
import com.badrylabs.hq.control.Drafts
import com.badrylabs.hq.crash.CrashReports
import com.badrylabs.hq.data.Cache
import com.badrylabs.hq.data.Repository
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.lock.Biometrics
import com.badrylabs.hq.lock.Lock
import com.badrylabs.hq.lock.PhoneBiometrics
import com.badrylabs.hq.push.FirebasePushTokens
import com.badrylabs.hq.push.Mutes
import com.badrylabs.hq.push.Notifications
import com.badrylabs.hq.push.PushHost
import com.badrylabs.hq.push.PushRegistration
import com.badrylabs.hq.ui.ThemeChoice
import com.badrylabs.hq.update.Installer
import com.badrylabs.hq.update.PhoneInstaller
import com.badrylabs.hq.update.UpdateNews
import com.badrylabs.hq.update.Updater
import com.badrylabs.hq.widget.Widgets
import com.badrylabs.hq.work.RefreshHost
import com.badrylabs.hq.work.RefreshJob
import com.badrylabs.hq.work.RefreshSchedule
import io.ktor.client.engine.HttpClientEngine
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch

/** Builds the layers once. The screens take what they need from here. Open for the tests. */
open class HqApp : Application(), RefreshHost, PushHost {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val cache by lazy { Cache.open(this) }

    val updateNews by lazy { UpdateNews(this, getSharedPreferences("update", MODE_PRIVATE)) }
    protected open val installer: Installer by lazy { PhoneInstaller(this, updateNews) }
    val updates: Updater by lazy { Updater(BuildConfig.VERSION_CODE.toLong(), File(noBackupFilesDir, "update"), { api }, installer, scope) }
    override val session by lazy {
        SessionStore(File(noBackupFilesDir, "session"), TokenCipher(::keystoreKey), ::wipe)
    }
    val api by lazy {
        // The web dashboard knows this phone by the first word.
        val userAgent = "badrylabs-hq/${BuildConfig.VERSION_NAME} (Android ${Build.VERSION.RELEASE}; ${Build.MODEL})"
        HqApi(
            engine(),
            BuildConfig.HQ_URL,
            ClientInfo(userAgent, BuildConfig.VERSION_CODE),
            session,
            updates::refusedByServer,
            onBroken = { connections.drop() },
        )
    }
    val repository by lazy { Repository(api, cache.answers(), session) }
    /** The people and businesses of the apps, in memory only. */
    val control by lazy { Control(api) }
    val drafts by lazy { Drafts(getSharedPreferences("drafts", MODE_PRIVATE)) }
    override val push by lazy {
        val store = getSharedPreferences("push", MODE_PRIVATE)
        PushRegistration(api, FirebasePushTokens(this), store, Build.MODEL, BuildConfig.VERSION_NAME)
    }
    val signIn by lazy {
        SignIn(api, session, beforeSignOut = push::unregister) {
            lock.signedIn()
            RefreshSchedule.start(this)
        }
    }
    override val refreshJob by lazy {
        RefreshJob(session, repository, push::register, ::lookForUpdate) {
            Widgets.redraw(this)
            notifications.fillStories()
        }
    }

    private suspend fun lookForUpdate() {
        updates.check()
        updates.state.value.next?.let(updateNews::offer)
    }

    override val notifications by lazy {
        Notifications(this, session, Mutes(getSharedPreferences("mutes", MODE_PRIVATE)), repository::storedStory)
    }

    /** What belongs to the phone and not to a session. */
    private val choices by lazy { getSharedPreferences("choices", MODE_PRIVATE) }
    val theme by lazy { ThemeChoice(choices) }
    open val biometrics: Biometrics by lazy { PhoneBiometrics(this) }
    val lock by lazy { Lock(choices, biometrics) }

    private val connections by lazy { Connections() }
    protected open fun engine(): HttpClientEngine = connections.engine()

    override fun onCreate() {
        super.onCreate()
        val crashes = CrashReports(File(noBackupFilesDir, "crash.json"), BuildConfig.VERSION_NAME, Build.VERSION.SDK_INT)
        crashes.watch()
        scope.launch { crashes.send(api::reportCrash) }
        Notifications.createChannels(this)
        scope.launch {
            if (session.token() != null) RefreshSchedule.start(this@HqApp) else session.wipeIfSignedOut()
            Widgets.publishPreviews(this@HqApp, choices, BuildConfig.VERSION_CODE)
        }
        // What the owner sees or changes in the app shows on the home screen as well.
        scope.launch {
            combine(session.signedIn, repository.kept(Screens.overview()), repository.newStories, ::Triple)
                .distinctUntilChanged().conflate().collect { Widgets.redraw(this@HqApp) }
        }
    }

    /** Another language or text size: the words of the widgets are drawn, so they are drawn again. */
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        scope.launch { Widgets.redraw(this@HqApp) }
    }

    private suspend fun wipe() {
        cache.answers().clear()
        RefreshSchedule.stop(this)
        notifications.clear()
        notifications.mutes.forget()
        push.forget()
        control.forget()
        drafts.clear()
        Widgets.redraw(this)
    }
}
