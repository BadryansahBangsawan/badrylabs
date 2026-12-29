package com.badrylabs.hq.push

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.api
import com.badrylabs.hq.api.error
import com.badrylabs.hq.api.json
import io.ktor.http.HttpMethod
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class PushRegistrationTest {
    private var status = 200
    private val server = FakeServer {
        if (status == 200) json("""{"ok":true}""") else json(error("not_found"), status)
    }
    private var address: String? = "fcm-1"
    private var discarded = 0
    private val tokens = object : PushTokens {
        override suspend fun current() = address
        override suspend fun discard() {
            discarded++
        }
    }
    private val context = ApplicationProvider.getApplicationContext<Context>()
    private val store = context.getSharedPreferences("push", Context.MODE_PRIVATE)
    private val push = PushRegistration(api(server), tokens, store, "Pixel", "1.0.0")

    @Test
    fun `the address is told once, and again after a failure`() = runTest {
        status = 404
        push.register()
        status = 200
        push.register()
        push.register()
        assertEquals(2, server.requests.size)
        assertEquals("""{"fcmToken":"fcm-1","name":"Pixel","appVersion":"1.0.0"}""", server.bodies.last())
    }

    @Test
    fun `without push set up nothing is sent`() = runTest {
        address = null
        push.register()
        push.unregister()
        push.forget()
        assertEquals(0, server.requests.size)
        assertEquals(0, discarded)
    }

    @Test
    fun `sign-out takes the address off the server and discards it`() = runTest {
        push.register()
        push.unregister()
        push.forget()
        assertEquals(HttpMethod.Delete, server.requests.last().method)
        assertEquals("""{"fcmToken":"fcm-1"}""", server.bodies.last())
        assertEquals(1, discarded)
    }
}
