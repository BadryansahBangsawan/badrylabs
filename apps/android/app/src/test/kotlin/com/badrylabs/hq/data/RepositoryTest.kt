package com.badrylabs.hq.data

import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.badrylabs.hq.api.ALERTS
import com.badrylabs.hq.api.ClientInfo
import com.badrylabs.hq.api.FakeServer
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.error
import com.badrylabs.hq.api.json
import com.badrylabs.hq.api.thrownBy
import com.badrylabs.hq.auth.SessionStore
import com.badrylabs.hq.auth.TokenCipher
import java.io.IOException
import javax.crypto.KeyGenerator
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.take
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class RepositoryTest {
    @get:Rule val folder = TemporaryFolder()

    private val cache = Room.inMemoryDatabaseBuilder(ApplicationProvider.getApplicationContext(), Cache::class.java)
        .allowMainThreadQueries() // for the row count below
        .build()
    private val key = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    private val session by lazy {
        SessionStore(folder.root.resolve("session"), TokenCipher { key }) { cache.answers().clear() }
    }

    private var answer = ALERTS
    private var status = 200
    private var reachable = true
    private var duringCall: suspend () -> Unit = {}
    private val server = FakeServer {
        duringCall()
        if (!reachable) throw IOException("gone")
        json(answer, status)
    }
    private val api by lazy { HqApi(server.engine, "https://hq.test", ClientInfo("ua", 1), session) }
    private var clock = 1_000L
    private val repository by lazy { Repository(api, cache.answers(), session) { clock } }

    @After fun close() = cache.close()

    @Test
    fun `the first look has nothing stored, then the answer with its time`() = runTest {
        session.start("tok")
        val (first, second) = repository.observe(Screens.alerts).take(2).toList()
        assertNull(first.stored)
        assertTrue(first.refreshing)
        assertEquals(1_000L, second.stored!!.at)
        assertFalse(second.refreshing)
        assertNull(second.error)
    }

    @Test
    fun `offline shows the stored answer with its old time and says why`() = runTest {
        session.start("tok")
        repository.refresh(Screens.alerts)
        reachable = false
        clock = 9_000
        val (first, second) = repository.observe(Screens.alerts).take(2).toList()
        assertEquals(1_000L, first.stored!!.at)
        assertEquals(1_000L, second.stored!!.at)
        assertTrue(second.error is HqException.Unreachable)
    }

    @Test
    fun `a 401 signs out and empties the cache`() = runTest {
        session.start("tok")
        repository.refresh(Screens.alerts)
        status = 401
        answer = error("unauthorized")
        thrownBy<HqException.Refused> { repository.refresh(Screens.alerts) }
        assertNull(session.token())
        assertNull(repository.stored(Screens.alerts))
    }

    @Test
    fun `an answer that arrives after sign-out is not stored`() = runTest {
        session.start("tok")
        duringCall = { session.end() }
        repository.refresh(Screens.alerts)
        assertNull(cache.answers().get("alerts"))
    }

    @Test
    fun `something deleted on the server leaves the store`() = runTest {
        session.start("tok")
        answer = """{"id":"s1","text":"t","name":"n","contact":"c","state":"new","createdAt":"2026-12-29T00:00:00Z"}"""
        repository.refresh(Screens.story("s1"))
        assertNotNull(repository.stored(Screens.story("s1")))
        status = 404
        answer = error("not_found")
        thrownBy<HqException.Refused> { repository.refresh(Screens.story("s1")) }
        assertNull(repository.stored(Screens.story("s1")))
    }

    @Test
    fun `no user of an app reaches the disk`() = runTest {
        session.start("tok")
        answer = """{"items":[{"id":"h1","source":"audit","at":"2026-12-29T00:00:00Z","actor":"owner",
            "action":"account.disable","app":"catatkerja","target":"someone@example.com","result":"ok",
            "label":"Someone"}],"page":1,"pageSize":20,"total":1}"""
        assertEquals("someone@example.com", repository.refresh(Screens.history).items.single().target)
        assertFalse(cache.answers().get("history")!!.body.contains("omeone"))

        answer = """{"items":[],"page":1,"pageSize":20,"total":0,
            "counts":{"all":0,"active":0,"never":0,"disabled":0}}"""
        api.accounts(OpsAppSlug.catatkerja)
        assertEquals("history", cache.answers().observe("history").first()!!.key)
        cache.query("SELECT COUNT(*) FROM answers", null).use {
            it.moveToFirst()
            assertEquals(1, it.getInt(0))
        }
    }

    @Test
    fun `a stored answer that no longer fits counts as none`() = runTest {
        cache.answers().put(Answer("alerts", """{"old":true}""", 1))
        assertNull(repository.stored(Screens.alerts))
    }
}
