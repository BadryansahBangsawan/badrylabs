package com.badrylabs.hq

import android.app.Application
import android.os.Build
import com.badrylabs.hq.api.ClientInfo
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.auth.SessionStore
import com.badrylabs.hq.auth.SignIn
import com.badrylabs.hq.auth.TokenCipher
import com.badrylabs.hq.auth.keystoreKey
import com.badrylabs.hq.data.Cache
import com.badrylabs.hq.data.Repository
import com.badrylabs.hq.push.FirebasePushTokens
import com.badrylabs.hq.push.Notifications
import com.badrylabs.hq.push.PushHost
import com.badrylabs.hq.push.PushRegistration
import com.badrylabs.hq.update.VersionCheck
import com.badrylabs.hq.update.playNewest
import com.badrylabs.hq.work.RefreshHost
import com.badrylabs.hq.work.RefreshJob
import com.badrylabs.hq.work.RefreshSchedule
import io.ktor.client.engine.okhttp.OkHttp
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** Builds the layers once. The screens take what they need from here. Open for the start test. */
open class HqApp : Application(), RefreshHost, PushHost {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val cache by lazy { Cache.open(this) }

    val versions by lazy { VersionCheck(BuildConfig.VERSION_CODE, playNewest(this, BuildConfig.VERSION_CODE)) }
    override val session by lazy {
        SessionStore(File(noBackupFilesDir, "session"), TokenCipher(::keystoreKey), ::wipe)
    }
    val api by lazy {
        val userAgent = "badry.labs hq/${BuildConfig.VERSION_NAME} (Android ${Build.VERSION.RELEASE}; ${Build.MODEL})"
        // OkHttp would repeat a write by itself after a dropped connection.
        val engine = OkHttp.create { config { retryOnConnectionFailure(false) } }
        HqApi(engine, BuildConfig.HQ_URL, ClientInfo(userAgent, BuildConfig.VERSION_CODE), session, versions::refusedByServer)
    }
    val repository by lazy { Repository(api, cache.answers(), session) }
    override val push by lazy {
        val store = getSharedPreferences("push", MODE_PRIVATE)
        PushRegistration(api, FirebasePushTokens(this), store, Build.MODEL, BuildConfig.VERSION_NAME)
    }
    val signIn by lazy {
        SignIn(api, session, beforeSignOut = push::unregister, afterSignIn = { RefreshSchedule.start(this) })
    }
    override val refreshJob by lazy { RefreshJob(session, repository, push::register) }

    override fun onCreate() {
        super.onCreate()
        Notifications.createChannels(this)
        scope.launch {
            if (session.token() != null) RefreshSchedule.start(this@HqApp) else session.wipeIfSignedOut()
        }
    }

    private suspend fun wipe() {
        cache.answers().clear()
        RefreshSchedule.stop(this)
        Notifications.clear(this)
        push.forget()
    }
}
