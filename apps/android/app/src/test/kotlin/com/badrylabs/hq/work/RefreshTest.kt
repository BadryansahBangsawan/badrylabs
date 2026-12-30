package com.badrylabs.hq.work

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.work.NetworkType
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.testing.WorkManagerTestInitHelper
import com.badrylabs.hq.api.ClientInfo
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.error
import com.badrylabs.hq.api.json
import com.badrylabs.hq.auth.SessionStore
import com.badrylabs.hq.auth.TokenCipher
import com.badrylabs.hq.data.Cache
import com.badrylabs.hq.data.Repository
import javax.crypto.KeyGenerator
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class RefreshTest {
    @get:Rule val folder = TemporaryFolder()

    private val context = ApplicationProvider.getApplicationContext<Context>()
    private val cache = Room.inMemoryDatabaseBuilder(context, Cache::class.java).build()
    private val key = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    private val session by lazy { SessionStore(folder.root.resolve("session"), TokenCipher { key }) {} }
    private var status = 500
    private var redrawn = 0
    private val server = FakeServer { json(error("unauthorized"), status) }
    private val job by lazy {
        val api = HqApi(server.engine, "https://hq.test", ClientInfo("ua", 1), session)
        RefreshJob(session, Repository(api, cache.answers(), session), redraw = { redrawn++ })
    }

    @After fun close() = cache.close()

    @Test
    fun `without a session nothing is asked`() = runTest {
        job.run()
        assertEquals(0, server.requests.size)
    }

    @Test
    fun `one failing screen does not stop the others`() = runTest {
        session.start("tok")
        status = 404
        job.run()
        assertEquals(
            listOf("/api/v1/overview", "/api/v1/stories", "/api/v1/alerts"),
            server.requests.map { it.url.encodedPath },
        )
    }

    @Test
    fun `the widgets are drawn again after every run, also when nothing came`() = runTest {
        job.run()
        session.start("tok")
        job.run()
        assertEquals(2, redrawn)
    }

    @Test
    fun `a revoked session stops at the first answer`() = runTest {
        session.start("tok")
        status = 401
        job.run()
        assertEquals(1, server.requests.size)
        assertNull(session.token())
    }

    @Test
    fun `it is scheduled every 30 minutes, once, only with a network, and can be stopped`() {
        WorkManagerTestInitHelper.initializeTestWorkManager(context)
        RefreshSchedule.start(context)
        RefreshSchedule.start(context)
        val work = WorkManager.getInstance(context).getWorkInfosForUniqueWork(RefreshSchedule.PERIODIC).get().single()
        assertEquals(30 * 60 * 1000L, work.periodicityInfo!!.repeatIntervalMillis)
        assertEquals(NetworkType.CONNECTED, work.constraints.requiredNetworkType)

        RefreshSchedule.stop(context)
        val stopped = WorkManager.getInstance(context).getWorkInfosForUniqueWork(RefreshSchedule.PERIODIC).get().single()
        assertEquals(WorkInfo.State.CANCELLED, stopped.state)
    }
}
