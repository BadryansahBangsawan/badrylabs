package com.badrylabs.hq

import androidx.test.core.app.ApplicationProvider
import androidx.work.testing.WorkManagerTestInitHelper
import com.badrylabs.hq.push.FirebasePushTokens
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** On a phone WorkManager starts itself before the application does; here it has to be done first. */
class StartedApp : HqApp() {
    override fun onCreate() {
        WorkManagerTestInitHelper.initializeTestWorkManager(this)
        super.onCreate()
    }
}

/** The real application and activity, as the build is made: without `google-services.json`. */
@RunWith(RobolectricTestRunner::class)
@Config(application = StartedApp::class)
class AppStartTest {
    private val app = ApplicationProvider.getApplicationContext<HqApp>()

    @Test
    fun `the app opens signed out and has no push address`() = runBlocking {
        Robolectric.buildActivity(MainActivity::class.java).setup().use {
            assertNull(app.session.token())
            assertNull(FirebasePushTokens(app).current())
            app.push.register()
        }
    }
}
