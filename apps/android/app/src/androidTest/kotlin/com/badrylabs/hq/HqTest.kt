package com.badrylabs.hq

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.graphics.Bitmap
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.ThemeMode
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Rule
import org.junit.rules.RuleChain
import org.junit.rules.TestWatcher
import org.junit.runner.Description

/** The whole app on the phone, from a clean start for each test. */
abstract class HqTest {
    val compose = createEmptyComposeRule()

    /** What was on screen when a test failed, in the app's own files. */
    private val picture = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            val shot = InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot() ?: return
            File(app.getExternalFilesDir("failed"), "${description.methodName}.png").outputStream().use { shot.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }

        // Not in @After, which would close the screen before the picture.
        override fun finished(description: Description) {
            if (::scenario.isInitialized) scenario.close()
        }
    }

    @get:Rule val rules: RuleChain = RuleChain.outerRule(compose).around(picture)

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
        app.phone.allows = true
        app.phone.answer = null
        app.phone.installed.clear()
        // Forgets the version that the test before offered.
        app.updates.check()
        server.requests.clear()
    }

    protected fun close() = scenario.close()

    protected fun open(to: Destination? = null, signedIn: Boolean = true) {
        // A second opening in one test goes on with the session and what it stored.
        if (signedIn) runBlocking { if (app.session.token() == null) app.session.start("token") }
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

    /** Taps a button or row by its words; [front] when a panel lies over a page that has them too. */
    protected fun tap(text: String, front: Boolean = false) {
        see(text)
        val targets = compose.onAllNodes(hasText(text) and androidx.compose.ui.test.hasClickAction())
        (if (front) targets.onLast() else targets.onFirst()).press()
    }

    /** Taps once it stands still: sheets slide in, and the keyboard pushes the screen up. */
    protected fun SemanticsNodeInteraction.press() {
        var last: Rect? = null
        var still = 0
        compose.waitUntil("standing still", 10_000) {
            runCatching { performScrollTo() }
            SystemClock.sleep(80)
            val now = fetchSemanticsNode().boundsInWindow
            still = if (now == last) still + 1 else 0
            last = now
            still == 3
        }
        performClick()
    }

    protected fun type(field: String, text: String) {
        val node = compose.onNode(hasSetTextAction() and hasContentDescription(field))
        node.performTextReplacement(text)
        // It comes when the phone gets to it, and moves what is tapped next.
        compose.waitUntil("the keyboard", 10_000) { "mInputShown=true" in shell("dumpsys input_method") }
    }

    protected fun shell(command: String): String {
        val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
        return ParcelFileDescriptor.AutoCloseInputStream(automation.executeShellCommand(command)).use { it.readBytes().decodeToString() }
    }

    protected fun asked(request: String) = compose.waitUntil("$request sent", 10_000) {
        synchronized(server.requests) { server.requests.any { it.startsWith(request) } }
    }

    protected fun SemanticsNodeInteraction.shown() {
        runCatching { performScrollTo() }
        assertIsDisplayed()
    }

    /** Back as the phone does it, for a sheet or dialog: those have a window of their own. */
    protected fun backOnSheet() {
        compose.waitForIdle()
        InstrumentationRegistry.getInstrumentation().uiAutomation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
    }

    /** Waits first: what back does can depend on what was just typed. */
    protected fun back() {
        compose.waitForIdle()
        scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
    }
}
