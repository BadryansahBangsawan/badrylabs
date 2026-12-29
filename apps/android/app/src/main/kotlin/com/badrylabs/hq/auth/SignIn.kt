package com.badrylabs.hq.auth

import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.HqJson
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonPrimitive

/**
 * Sign-in in two steps: the password gives a cookie that lasts 10 minutes, the code turns it into a
 * bearer token. Only the token is kept; the cookie stays in memory.
 */
class SignIn(
    private val api: HqApi,
    private val session: SessionStore,
    /** What needs the session one last time, such as taking this phone off the push list. */
    private val beforeSignOut: suspend () -> Unit = {},
    private val afterSignIn: () -> Unit = {},
) {
    /** The password was right. Not printable on purpose. */
    class CodeStep internal constructor(internal val cookie: String)

    suspend fun password(email: String, password: String): CodeStep {
        val answer = api.auth("/api/auth/sign-in/email", body("email" to email, "password" to password))
        val asksForCode = runCatching {
            HqJson.decodeFromString<JsonObject>(answer.body)["twoFactorRedirect"]?.jsonPrimitive?.booleanOrNull
        }.getOrNull() == true
        // "name=value" of every cookie that is being set, not of those being removed.
        val cookie = answer.headers.getAll("Set-Cookie").orEmpty()
            .map { it.substringBefore(';').trim() }
            .filter { it.substringAfter('=', "").isNotEmpty() }
            .joinToString("; ")
        if (!asksForCode || cookie.isEmpty()) throw HqException.Unreadable()
        return CodeStep(cookie)
    }

    suspend fun code(step: CodeStep, code: String) = verify("verify-totp", step, code)

    suspend fun recoveryCode(step: CodeStep, code: String) = verify("verify-backup-code", step, code)

    private suspend fun verify(path: String, step: CodeStep, code: String) {
        val answer = api.auth("/api/auth/two-factor/$path", body("code" to code), step.cookie)
        val token = answer.headers["set-auth-token"] ?: throw HqException.Unreadable()
        // Signing in again instead of a fingerprint: the session before this one is not left behind.
        if (session.token() != null) {
            try {
                api.auth("/api/auth/sign-out", "{}")
            } catch (_: HqException) {
                // It ends by itself later, and the list of devices still has it.
            }
        }
        session.start(token)
        afterSignIn()
    }

    /**
     * Revokes the session on the server and clears the phone. The phone is cleared either way;
     * `false` means the server was not reached and the device has to be removed on the web.
     */
    suspend fun signOut(): Boolean {
        if (session.token() == null) return true
        try {
            beforeSignOut()
            api.auth("/api/auth/sign-out", "{}")
            return true
        } catch (e: HqException) {
            // 401: the server had already dropped it.
            return e is HqException.Refused && e.status == 401
        } finally {
            withContext(NonCancellable) { session.end() }
        }
    }

    private fun body(vararg fields: Pair<String, String>) =
        JsonObject(fields.associate { (name, value) -> name to JsonPrimitive(value) }).toString()
}
