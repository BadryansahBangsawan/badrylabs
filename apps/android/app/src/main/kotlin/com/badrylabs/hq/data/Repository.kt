package com.badrylabs.hq.data

import com.badrylabs.hq.api.ErrorCode
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.auth.SessionStore
import kotlinx.coroutines.flow.Flow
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

    /** Fetches and stores. Call it after a write, and the screens that observe follow. */
    suspend fun <T> refresh(screen: Screen<T>): T {
        val token = session.token()
            ?: throw HqException.Refused(401, ErrorCode.unauthorized, "Sesi kamu habis. Masuk lagi.")
        val fresh = try {
            screen.fetch(api)
        } catch (e: HqException.Refused) {
            if (e.status == 404) answers.delete(screen.key)
            throw e
        }
        val body = HqJson.encodeToString(screen.serializer, screen.keep(fresh))
        session.whileCurrent(token) { answers.put(Answer(screen.key, body, now())) }
        return fresh
    }

    /** An answer stored by an older version may not fit any more; then there is none. */
    private fun <T> Answer.read(screen: Screen<T>): Stored<T>? =
        runCatching { Stored(HqJson.decodeFromString(screen.serializer, body), at) }.getOrNull()
}
