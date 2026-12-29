package com.badrylabs.hq.auth

import com.badrylabs.hq.api.Tokens
import java.io.File
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * The session token, sealed in [file]. [wipe] removes everything else that belongs to a session;
 * it runs when one ends and before the next one starts.
 */
class SessionStore(
    private val file: File,
    private val cipher: TokenCipher,
    private val wipe: suspend () -> Unit,
) : Tokens {
    private val lock = Mutex()
    private val state by lazy { MutableStateFlow(read()) }

    val signedIn: Flow<Boolean> get() = state.map { it != null }.distinctUntilChanged()

    override suspend fun token(): String? = state.value

    suspend fun start(token: String) = lock.withLock {
        state.value = null
        wipe()
        file.parentFile?.mkdirs()
        val next = File(file.path + ".new")
        next.writeBytes(cipher.seal(token.toByteArray()))
        check(next.renameTo(file)) { "the session could not be saved" }
        state.value = token
    }

    override suspend fun expire(token: String) = lock.withLock {
        if (state.value == token) clear()
    }

    suspend fun end() = lock.withLock { clear() }

    /** For the start of the app: removes what a session left behind if it ended half-way. */
    suspend fun wipeIfSignedOut() = lock.withLock {
        if (state.value == null) wipe()
    }

    /** Runs [block] only while [token] is still the session, so a late answer is not stored. */
    suspend fun whileCurrent(token: String, block: suspend () -> Unit) = lock.withLock {
        if (state.value == token) block()
    }

    private suspend fun clear() {
        file.delete()
        state.value = null
        wipe()
    }

    /** A file the key no longer opens counts as signed out. */
    private fun read(): String? = if (!file.exists()) {
        null
    } else {
        runCatching { cipher.open(file.readBytes()).decodeToString() }
            .onFailure { file.delete() }
            .getOrNull()
    }
}
