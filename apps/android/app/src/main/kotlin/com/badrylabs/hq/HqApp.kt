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
import com.badrylabs.hq.work.RefreshHost
import com.badrylabs.hq.work.RefreshJob
import com.badrylabs.hq.work.RefreshSchedule
import io.ktor.client.engine.okhttp.OkHttp
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** Builds the layers once. The screens take what they need from here. */
class HqApp : Application(), RefreshHost {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val cache by lazy { Cache.open(this) }

    val session by lazy {
        SessionStore(File(noBackupFilesDir, "session"), TokenCipher(::keystoreKey), ::wipe)
    }
    val api by lazy {
        val userAgent = "badry.labs hq/${BuildConfig.VERSION_NAME} (Android ${Build.VERSION.RELEASE}; ${Build.MODEL})"
        // OkHttp would repeat a write by itself after a dropped connection.
        val engine = OkHttp.create { config { retryOnConnectionFailure(false) } }
        HqApi(engine, BuildConfig.HQ_URL, ClientInfo(userAgent, BuildConfig.VERSION_CODE), session)
    }
    val repository by lazy { Repository(api, cache.answers(), session) }
    val signIn by lazy { SignIn(api, session, afterSignIn = { RefreshSchedule.start(this) }) }
    override val refreshJob by lazy { RefreshJob(session, repository) }

    override fun onCreate() {
        super.onCreate()
        scope.launch {
            if (session.token() != null) RefreshSchedule.start(this@HqApp) else session.wipeIfSignedOut()
        }
    }

    private suspend fun wipe() {
        cache.answers().clear()
        RefreshSchedule.stop(this)
    }
}
