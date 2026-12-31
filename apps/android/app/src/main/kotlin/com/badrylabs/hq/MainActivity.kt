package com.badrylabs.hq

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.ui.Entry
import com.badrylabs.hq.ui.EntryScreen
import com.badrylabs.hq.ui.Frame
import com.badrylabs.hq.ui.HqTheme
import com.badrylabs.hq.ui.LocalHq
import com.badrylabs.hq.ui.LocalSay
import com.badrylabs.hq.ui.LockScreen
import com.badrylabs.hq.ui.MustUpdate
import com.badrylabs.hq.ui.ThemeMode
import com.badrylabs.hq.ui.Work
import com.badrylabs.hq.ui.rememberNav
import com.badrylabs.hq.ui.rememberSay
import com.badrylabs.hq.update.Step
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    /** A link that has not been followed yet. */
    private var link by mutableStateOf<Intent?>(null)
    private val askToNotify = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}
    private val app get() = application as HqApp

    override fun onCreate(savedInstanceState: Bundle?) {
        var ready = false
        installSplashScreen().setKeepOnScreenCondition { !ready }
        super.onCreate(savedInstanceState)
        // After a turn or a restart the place is in the saved state, and the link is old.
        if (savedInstanceState == null) link = intent
        lifecycleScope.launch {
            // The splash stays until it is known which screen comes first.
            app.session.signedIn.first()
            ready = true
            repeatOnLifecycle(Lifecycle.State.CREATED) { app.lock.enabled.collect(::hideFromRecents) }
        }
        setContent {
            val mode by app.theme.mode.collectAsStateWithLifecycle()
            val dark = when (mode) {
                ThemeMode.Auto -> isSystemInDarkTheme()
                ThemeMode.Light -> false
                ThemeMode.Dark -> true
            }
            LaunchedEffect(dark) {
                val bars = if (dark) SystemBarStyle.dark(TRANSPARENT) else SystemBarStyle.light(TRANSPARENT, TRANSPARENT)
                enableEdgeToEdge(bars, bars)
                window.isNavigationBarContrastEnforced = false
            }
            HqTheme(dark) {
                CompositionLocalProvider(LocalHq provides app, LocalSay provides rememberSay()) {
                    Root()
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        link = intent
    }

    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) app.lock.leave()
    }

    @Composable
    private fun Root() {
        val signedIn by app.session.signedIn.collectAsStateWithLifecycle(initialValue = null)
        val update by app.updates.state.collectAsStateWithLifecycle()
        val locked by app.lock.locked.collectAsStateWithLifecycle()
        val work = viewModel { Work(app.api, app.repository, app.signIn) { app.resources } }
        val entry = viewModel { Entry(app.signIn) }
        val farewell by work.farewell.collectAsStateWithLifecycle()
        val nav = rememberNav()
        val kept = rememberSaveableStateHolder()
        /** The lock is opened with the password and the code instead. */
        var byCode by rememberSaveable { mutableStateOf(false) }

        LaunchedEffect(Unit) { app.updates.check() }
        // The phone asks before it installs, on a screen of its own.
        LaunchedEffect(update.step) {
            val asking = (update.step as? Step.Asking)?.takeIf { !it.opened } ?: return@LaunchedEffect
            asking.opened = true
            runCatching { startActivity(asking.question) }
        }
        LaunchedEffect(link) {
            val uri = link?.data
            link = null
            if (uri != null) nav.follow(DeepLink.backStack(uri))
        }
        var was by rememberSaveable { mutableStateOf(false) }
        LaunchedEffect(signedIn) {
            val now = signedIn ?: return@LaunchedEffect
            if (was && !now) {
                // The next session starts at the beginning, with nothing of this one.
                kept.removeState(HOME)
                nav.follow(emptyList())
                work.renewal.value = null
                byCode = false
                if (!work.left() && !entry.attempt.busy) work.farewell.value = R.string.session_ended
            }
            was = now
        }
        val opened = {
            byCode = false
            work.farewell.value = null
            if (Build.VERSION.SDK_INT >= 33) askToNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        when {
            // A newer version is only offered; one that hq no longer serves stops here.
            update.tooOld -> MustUpdate()
            signedIn == null -> Unit
            signedIn == false -> EntryScreen(entry, farewell, onDone = opened)
            locked && byCode -> EntryScreen(entry, null, onCancel = { byCode = false }, onDone = opened)
            locked -> LockScreen { byCode = true }
            else -> kept.SaveableStateProvider(HOME) { Frame(nav, work) }
        }
    }

    /** With the lock on, the list of recent apps shows an empty page. */
    private fun hideFromRecents(hide: Boolean) {
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(!hide)
        } else if (hide) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }

    private companion object {
        const val HOME = "home"
        const val TRANSPARENT = android.graphics.Color.TRANSPARENT
    }
}
