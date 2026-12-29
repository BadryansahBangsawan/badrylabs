package com.badrylabs.hq

import android.content.Intent
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.ThemeMode
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Before
import org.junit.Rule

/** The whole app on the phone, from a clean start for each test. */
abstract class HqTest {
    @get:Rule val compose = createEmptyComposeRule()

    protected val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as TestApp
    protected val server get() = app.server
    protected lateinit var scenario: ActivityScenario<MainActivity>

    @Before
    fun clean() = runBlocking {
        app.finger.enrolled = false
        app.lock.set(false)
        app.lock.open()
        app.theme.set(ThemeMode.Light)
        server.reset()
        app.session.end()
        server.requests.clear()
    }

    @After
    fun close() {
        if (::scenario.isInitialized) scenario.close()
    }

    protected fun open(to: Destination? = null, signedIn: Boolean = true) {
        if (signedIn) runBlocking { app.session.start("token") }
        val intent = Intent(app, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
        if (to != null) intent.data = DeepLink.of(to)
        scenario = ActivityScenario.launch(intent)
    }

    protected fun see(text: String): SemanticsNodeInteraction {
        compose.waitUntil("\"$text\" on screen", 10_000) {
            compose.onAllNodesWithText(text, substring = false).fetchSemanticsNodes().isNotEmpty()
        }
        return compose.onAllNodesWithText(text).onFirst()
    }

    protected fun seeNot(text: String) = compose.waitUntil("\"$text\" gone", 10_000) {
        compose.onAllNodesWithText(text).fetchSemanticsNodes().isEmpty()
    }

    protected fun named(name: String): SemanticsNodeInteraction {
        compose.waitUntil("\"$name\" there", 10_000) {
            compose.onAllNodes(hasContentDescription(name)).fetchSemanticsNodes().isNotEmpty()
        }
        return compose.onNodeWithContentDescription(name)
    }

    /** Taps a button or row by its words. */
    protected fun tap(text: String) {
        see(text)
        val target = compose.onAllNodes(hasText(text) and androidx.compose.ui.test.hasClickAction()).onFirst()
        runCatching { target.performScrollTo() }
        target.performClick()
    }

    protected fun type(field: String, text: String) {
        val node = compose.onNode(hasSetTextAction() and hasContentDescription(field))
        node.performTextReplacement(text)
    }

    protected fun asked(request: String) = compose.waitUntil("$request sent", 10_000) {
        synchronized(server.requests) { server.requests.any { it.startsWith(request) } }
    }

    protected fun SemanticsNodeInteraction.shown() {
        runCatching { performScrollTo() }
        assertIsDisplayed()
    }

    protected fun back() = scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
}
