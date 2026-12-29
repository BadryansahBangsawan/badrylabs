package com.badrylabs.hq

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.auth.SignIn
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.update.storePage
import java.text.DateFormat
import java.util.Date
import kotlinx.coroutines.launch

/** Unstyled on purpose: it shows that the layers work. The screens replace it. */
class MainActivity : ComponentActivity() {
    private var link by mutableStateOf<Uri?>(null)
    private val askToNotify = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        link = intent.data
        val app = application as HqApp
        setContent {
            MaterialTheme {
                Surface(Modifier.fillMaxSize()) {
                    Column(
                        Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Version(app)
                        val signedIn by app.session.signedIn.collectAsStateWithLifecycle(initialValue = null)
                        when (signedIn) {
                            true -> Apps(app)
                            false -> SignInForm(app)
                            null -> Unit
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        link = intent.data
    }

    @Composable
    private fun Version(app: HqApp) {
        val version by app.versions.state.collectAsStateWithLifecycle()
        LaunchedEffect(Unit) { app.versions.check() }
        Text(stringResource(R.string.version, BuildConfig.VERSION_NAME, version.installed, version.newest ?: "?"))
        if (version.mustUpdate) {
            Text(stringResource(R.string.must_update))
            Button({ runCatching { startActivity(storePage(packageName)) } }) { Text(stringResource(R.string.update)) }
        }
    }

    @Composable
    private fun SignInForm(app: HqApp) {
        var email by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("") }
        var code by remember { mutableStateOf("") }
        var step by remember { mutableStateOf<SignIn.CodeStep?>(null) }
        var failure by remember { mutableStateOf<HqException?>(null) }
        var busy by remember { mutableStateOf(false) }
        val scope = rememberCoroutineScope()

        fun attempt(block: suspend () -> Unit) {
            busy = true
            scope.launch {
                failure = try {
                    block()
                    null
                } catch (e: HqException) {
                    // The code step ran out: start again at the password.
                    if (e is HqException.Refused && e.status == 401 && e.field == null) step = null
                    e
                }
                busy = false
            }
        }

        val current = step
        if (current == null) {
            TextField(email, { email = it }, label = { Text(stringResource(R.string.email)) }, singleLine = true)
            TextField(
                password,
                { password = it },
                label = { Text(stringResource(R.string.password)) },
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                singleLine = true,
            )
            Button({ attempt { step = app.signIn.password(email.trim(), password) } }, enabled = !busy) {
                Text(stringResource(R.string.sign_in))
            }
        } else {
            TextField(code, { code = it }, label = { Text(stringResource(R.string.code)) }, singleLine = true)
            Button(
                {
                    attempt {
                        // Six digits come from the authenticator; anything else is a recovery code.
                        val typed = code.trim()
                        if (typed.length == 6 && typed.all(Char::isDigit)) {
                            app.signIn.code(current, typed)
                        } else {
                            app.signIn.recoveryCode(current, typed)
                        }
                        askPermission()
                    }
                },
                enabled = !busy,
            ) { Text(stringResource(R.string.sign_in)) }
        }
        failure?.let { Text(describe(it)) }
    }

    @Composable
    private fun Apps(app: HqApp) {
        val screen = remember { Screens.overview() }
        val data by remember { app.repository.observe(screen) }.collectAsStateWithLifecycle(initialValue = null)
        var leftOnServer by remember { mutableStateOf(false) }
        val scope = rememberCoroutineScope()

        Text(DeepLink.backStack(link).joinToString(" > "))
        data?.stored?.let { stored ->
            stored.value.apps.forEach { Text("${it.name}: ${it.status} ${it.version.orEmpty()}") }
            Text(stringResource(R.string.as_of, DateFormat.getDateTimeInstance().format(Date(stored.at))))
        }
        if (data?.refreshing != false) Text(stringResource(R.string.loading))
        data?.error?.let { Text(describe(it)) }
        Button({
            scope.launch { leftOnServer = !app.signIn.signOut() }
        }) { Text(stringResource(R.string.sign_out)) }
        if (leftOnServer) Text(stringResource(R.string.still_on_server))
    }

    @Composable
    private fun describe(failure: HqException) = when (failure) {
        is HqException.Refused -> failure.message.orEmpty()
        is HqException.Unreachable -> stringResource(R.string.offline)
        is HqException.Unreadable -> stringResource(R.string.unreadable)
    }

    private fun askPermission() {
        if (Build.VERSION.SDK_INT >= 33) askToNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
    }
}
