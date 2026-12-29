package com.badrylabs.hq.data

import com.badrylabs.hq.api.ErrorCode
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.auth.SessionStore
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map

data class Stored<T>(val value: T, val at: Long)

data class ScreenData<T>(
    /** `null`: nothing has arrived yet. */
    val stored: Stored<T>?,
    val refreshing: Boolean,
    /** Why [stored] could not be renewed. */
    val error: HqException? = null,
)

class Repository(
    private val api: HqApi,
    private val answers: AnswerDao,
    private val session: SessionStore,
    private val now: () -> Long = System::currentTimeMillis,
) {
    /** Shows what is stored at once, then asks the server and keeps following the store. */
    fun <T> observe(screen: Screen<T>): Flow<ScreenData<T>> = flow {
        emit(ScreenData(stored(screen), refreshing = true))
        val error = try {
            refresh(screen)
            null
        } catch (e: HqException) {
            e
        }
        emitAll(answers.observe(screen.key).map { ScreenData(it?.read(screen), refreshing = false, error) })
    }

    suspend fun <T> stored(screen: Screen<T>): Stored<T>? = answers.get(screen.key)?.read(screen)

    /** What is stored of [screen], and every change of it. Asks nobody. */
    fun <T> kept(screen: Screen<T>): Flow<Stored<T>?> = answers.observe(screen.key).map { it?.read(screen) }

    /**
     * What the owner has just changed, by screen. An answer that was asked for before the change
     * does not have it, so it may not cover it.
     */
    private val changes = ConcurrentHashMap<String, Int>()

    /** Fetches and stores. Call it after a write, and the screens that observe follow. */
    suspend fun <T> refresh(screen: Screen<T>): T {
        val token = signedIn()
        val before = changes[screen.key]
        val fresh = try {
            screen.fetch(api)
        } catch (e: HqException.Refused) {
            if (e.status == 404) answers.delete(screen.key)
            throw e
        }
        if (changes[screen.key] == before) write(token, screen, fresh, now())
        return fresh
    }

    /** Shows [change] at once. The time of the data stays: nothing new was heard from the server. */
    suspend fun <T> change(screen: Screen<T>, change: (T) -> T) {
        val stored = stored(screen) ?: return
        put(screen, change(stored.value), stored.at)
    }

    /** Stores what the server answered to a write. */
    suspend fun <T> put(screen: Screen<T>, value: T, at: Long = now()) {
        changes.merge(screen.key, 1, Int::plus)
        write(signedIn(), screen, value, at)
    }

    /** The number at the bell, from whichever answer is newest, so no screen asks a second time. */
    val openAlerts: Flow<Long> = answers.newest(COUNTED, "overview:").map { newest ->
        newest.firstNotNullOfOrNull { answer ->
            runCatching {
                val body = HqJson.parseToJsonElement(answer.body).jsonObject
                body["openAlerts"]?.jsonPrimitive?.longOrNull ?: body["open"]?.jsonArray?.size?.toLong()
            }.getOrNull()
        } ?: 0
    }.distinctUntilChanged().flowOn(Dispatchers.Default)

    /** A story by itself or from the newest list, whichever the phone has. */
    suspend fun storedStory(id: String): Story? =
        stored(Screens.story(id))?.value ?: stored(Screens.stories())?.value?.items?.find { it.id == id }

    /** How many stories nobody has read, from the newest list, whichever filter it was asked with. */
    val newStories: Flow<Stored<Long>?> = answers.newest(emptyList(), "stories:").map { newest ->
        newest.firstNotNullOfOrNull { it.read(Screens.stories()) }?.let { Stored(it.value.newCount, it.at) }
    }.distinctUntilChanged().flowOn(Dispatchers.Default)

    private suspend fun signedIn(): String = session.token()
        ?: throw HqException.Refused(401, ErrorCode.unauthorized, "Sesi kamu habis. Masuk lagi.")

    private suspend fun <T> write(token: String, screen: Screen<T>, value: T, at: Long) {
        val body = HqJson.encodeToString(screen.serializer, screen.keep(value))
        session.whileCurrent(token) { answers.put(Answer(screen.key, body, at)) }
    }

    /** An answer stored by an older version may not fit any more; then there is none. */
    private fun <T> Answer.read(screen: Screen<T>): Stored<T>? =
        runCatching { Stored(HqJson.decodeFromString(screen.serializer, body), at) }.getOrNull()

    private companion object {
        val COUNTED = listOf("site", "history", "settings", "alerts")
    }
}
