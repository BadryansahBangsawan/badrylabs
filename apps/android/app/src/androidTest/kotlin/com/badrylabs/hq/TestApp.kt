package com.badrylabs.hq

import android.Manifest
import android.app.Activity
import android.app.Application
import android.app.LocaleManager
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.LocaleList
import androidx.test.runner.AndroidJUnitRunner
import com.badrylabs.hq.lock.Biometrics
import kotlinx.coroutines.CompletableDeferred

/** The real application on a server and a finger that the test controls. */
class TestApp : HqApp() {
    val server = FakeHq()
    val finger = FakeFinger()
    override val biometrics: Biometrics get() = finger
    override fun engine() = server.engine
}

class FakeFinger : Biometrics {
    var enrolled = false
    private var asked = CompletableDeferred<Biometrics.Outcome>()

    /** What the owner does at the question that is on screen. */
    fun answer(outcome: Biometrics.Outcome) {
        asked.complete(outcome)
    }

    override fun available() = enrolled
    override fun byFace() = false
    override suspend fun ask(activity: Activity): Biometrics.Outcome {
        asked = CompletableDeferred()
        return asked.await()
    }
}

class HqRunner : AndroidJUnitRunner() {
    override fun newApplication(loader: ClassLoader, name: String, context: Context): Application =
        super.newApplication(loader, TestApp::class.java.name, context)

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        // Unless a test says otherwise, in the language of the drawings.
        targetContext.getSystemService(LocaleManager::class.java).applicationLocales = LocaleList.forLanguageTags("id-ID")
        // Otherwise the question of the system lies over the first screen after signing in.
        if (Build.VERSION.SDK_INT >= 33) uiAutomation.grantRuntimePermission(targetContext.packageName, Manifest.permission.POST_NOTIFICATIONS)
    }
}
