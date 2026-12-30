package com.badrylabs.hq.lock

import android.app.Activity
import android.app.Application
import android.content.SharedPreferences
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class)
class LockTest {
    private val store: SharedPreferences = ApplicationProvider.getApplicationContext<Application>().getSharedPreferences("lock", 0)
    private var enrolled = true
    private val finger = object : Biometrics {
        override fun available() = enrolled
        override fun byFace() = false
        override suspend fun ask(activity: Activity) = Biometrics.Outcome.Opened
    }

    private fun lock() = Lock(store, finger)

    @Test
    fun `it starts with the first sign-in where the phone can do it`() {
        val lock = lock()
        assertFalse(lock.enabled.value)
        lock.signedIn()
        assertTrue(lock.enabled.value)
        assertFalse(lock.locked.value)
        lock.leave()
        assertTrue(lock.locked.value)
        lock.open()
        assertFalse(lock.locked.value)
    }

    @Test
    fun `it is closed after the process was gone`() {
        lock().signedIn()
        assertTrue(lock().locked.value)
    }

    @Test
    fun `switched off by the owner it stays off`() {
        lock().set(false)
        val lock = lock()
        lock.signedIn()
        lock.leave()
        assertFalse(lock.enabled.value)
        assertFalse(lock.locked.value)
    }

    @Test
    fun `without a finger the way in with the code switches it off`() {
        lock().signedIn()
        enrolled = false
        val lock = lock()
        assertTrue(lock.locked.value)
        lock.signedIn()
        lock.leave()
        assertFalse(lock.locked.value)
    }
}
