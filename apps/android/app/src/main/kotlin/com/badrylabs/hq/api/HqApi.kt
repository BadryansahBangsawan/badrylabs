package com.badrylabs.hq.api

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.HttpTimeoutConfig
import io.ktor.client.plugins.timeout
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.prepareGet
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.content.TextContent
import io.ktor.http.encodeURLPathPart
import io.ktor.utils.io.readAvailable
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.serializer

/** The session token, wherever it is kept. */
interface Tokens {
    suspend fun token(): String?

    /** The server no longer knows [token]. Ends the session only if it is still the current one. */
    suspend fun expire(token: String)
}

/** What the server is told about this install; it shows [userAgent] in the list of devices. */
data class ClientInfo(val userAgent: String, val versionCode: Int)

val HqJson = Json { ignoreUnknownKeys = true }

/**
 * The calls of `openapi.json`. Reads are tried twice, writes once, and every write carries an
 * idempotency key. A 401 on a call that sent the token ends the session.
 */
class HqApi(
    engine: HttpClientEngine,
    baseUrl: String,
    private val client: ClientInfo,
    private val tokens: Tokens,
    private val onUpgradeRequired: () -> Unit = {},
    /** A connection failed; called before a read is tried again. */
    private val onBroken: () -> Unit = {},
) {
    private val base = baseUrl.trimEnd('/')
    private val http = HttpClient(engine) {
        expectSuccess = false
        // A redirect would carry the token to wherever it points.
        followRedirects = false
        install(HttpTimeout) {
            connectTimeoutMillis = 5_000
            socketTimeoutMillis = 10_000
            requestTimeoutMillis = 15_000
        }
    }

    internal class Answer(val headers: Headers, val body: String)

    suspend fun overview(days: Int = 30, app: AppSlug? = null) =
        call(Endpoints.getOverview, query = mapOf("days" to days, "app" to app?.name))

    suspend fun stories(state: StoryState? = null, page: Int = 1, pageSize: Int = 20) = call(
        Endpoints.listStories,
        query = mapOf("state" to state?.let(::wire), "page" to page, "pageSize" to pageSize),
    )

    suspend fun story(id: String) = call(Endpoints.getStory, mapOf("id" to id))

    suspend fun updateStory(id: String, state: StoryState) =
        call(Endpoints.updateStory, mapOf("id" to id), body = json(StoryPatch(state)))

    suspend fun deleteStory(id: String) = call(Endpoints.deleteStory, mapOf("id" to id))

    suspend fun site() = call(Endpoints.getSite)

    suspend fun saveSite(draft: SiteDraft) = call(Endpoints.saveSite, body = json(draft))

    suspend fun publishSite() = call(Endpoints.publishSite)

    suspend fun revertSite() = call(Endpoints.revertSite)

    suspend fun alerts() = call(Endpoints.getAlerts)

    suspend fun history(
        app: AppSlug? = null,
        actor: HistoryActor? = null,
        action: String? = null,
        page: Int = 1,
        pageSize: Int = 20,
    ) = call(
        Endpoints.getHistory,
        query = mapOf("app" to app?.name, "actor" to actor?.name, "action" to action, "page" to page, "pageSize" to pageSize),
    )

    suspend fun settings() = call(Endpoints.getSettings)

    suspend fun saveSettings(settings: SettingsInput) = call(Endpoints.saveSettings, body = json(settings))

    suspend fun addDevice(device: DeviceRegistration) = call(Endpoints.addDevice, body = json(device))

    suspend fun removeDevice(device: DeviceRemoval) = call(Endpoints.removeDevice, body = json(device))

    suspend fun sessions() = call(Endpoints.listSessions)

    suspend fun signOutSession(id: String) = call(Endpoints.signOutSession, mapOf("id" to id))

    suspend fun signOutAll() = call(Endpoints.signOutAll)

    suspend fun security() = call(Endpoints.getSecurity)

    suspend fun changePassword(change: PasswordChange) = call(Endpoints.changePassword, body = json(change))

    /** The old authenticator works until [confirmAuthenticator] is answered. */
    suspend fun startAuthenticator(start: AuthenticatorStart) =
        call(Endpoints.startAuthenticator, body = json(start))

    suspend fun confirmAuthenticator(totp: String) =
        call(Endpoints.confirmAuthenticator, body = json(AuthenticatorCheck(totp)))

    suspend fun createRecoveryCodes(check: PasswordCheck) =
        call(Endpoints.createRecoveryCodes, body = json(check))

    /** Names and emails of other apps' users: shown, never stored. */
    suspend fun accounts(
        app: OpsAppSlug,
        q: String? = null,
        filter: String? = null,
        organizationId: String? = null,
        page: Int = 1,
        pageSize: Int = 20,
    ) = call(
        Endpoints.listAccounts,
        mapOf("slug" to app.name),
        mapOf("q" to q, "filter" to filter, "organizationId" to organizationId, "page" to page, "pageSize" to pageSize),
    )

    suspend fun organizations(
        app: OpsAppSlug,
        q: String? = null,
        filter: String? = null,
        page: Int = 1,
        pageSize: Int = 20,
    ) = call(
        Endpoints.listOrganizations,
        mapOf("slug" to app.name),
        mapOf("q" to q, "filter" to filter, "page" to page, "pageSize" to pageSize),
    )

    /** Only counts: no name or address of anybody. */
    suspend fun appDetails(app: AppSlug) = call(Endpoints.getAppDetails, mapOf("slug" to app.name))

    suspend fun organization(app: OpsAppSlug, id: String) =
        call(Endpoints.getOrganization, mapOf("slug" to app.name, "id" to id))

    suspend fun organizationEvents(app: OpsAppSlug, id: String, page: Int = 1, pageSize: Int = 20) = call(
        Endpoints.listOrganizationEvents,
        mapOf("slug" to app.name, "id" to id),
        mapOf("page" to page, "pageSize" to pageSize),
    )

    /** How many people an announcement would reach now. */
    suspend fun audience(app: OpsAppSlug, audience: OpsAction.Audience, organizationId: String? = null) = call(
        Endpoints.getAudience,
        mapOf("slug" to app.name),
        mapOf("audience" to audience.name, "organizationId" to organizationId),
    )

    suspend fun androidRelease() = call(Endpoints.getAndroidRelease)

    /** Answered with nothing, and sent without the token: nobody has to be signed in to crash. */
    suspend fun reportCrash(crash: AndroidCrash) {
        send(HttpMethod.Post, Endpoints.reportAndroidCrash.path, body = json(crash), withToken = false)
    }

    /**
     * Writes the file of a version to [to], after what is there already. [onBytes] hears how much
     * of it there is. The token stays here: the file is for everybody.
     */
    suspend fun downloadAndroid(versionCode: Long, to: File, onBytes: (Long) -> Unit) {
        val there = to.length()
        try {
            http.prepareGet(base + Endpoints.ANDROID_PACKAGE.replace("{versionCode}", "$versionCode")) {
                timeout {
                    requestTimeoutMillis = HttpTimeoutConfig.INFINITE_TIMEOUT_MS
                    socketTimeoutMillis = DOWNLOAD_SILENCE_MS
                }
                header(HttpHeaders.UserAgent, client.userAgent)
                header("X-App-Version", client.versionCode)
                if (there > 0) header(HttpHeaders.Range, "bytes=$there-")
            }.execute { response ->
                val status = response.status.value
                if (status != 200 && status != 206) throw refusal(status, Answer(response.headers, response.bodyAsText()))
                // A server that sends it from the start gets a file from the start.
                val goesOn = status == 206
                var bytes = if (goesOn) there else 0
                val body = response.bodyAsChannel()
                val buffer = ByteArray(64 * 1024)
                withContext(Dispatchers.IO) {
                    FileOutputStream(to, goesOn).use { out ->
                        while (true) {
                            val read = body.readAvailable(buffer)
                            if (read < 0) break
                            out.write(buffer, 0, read)
                            bytes += read
                            onBytes(bytes)
                        }
                    }
                }
            }
        } catch (e: IOException) {
            onBroken()
            throw HqException.Unreachable(e)
        }
    }

    /** [idempotencyKey] stays the same while the owner repeats one intent, so it happens once. */
    suspend fun runAction(app: OpsAppSlug, request: ActionRequest, idempotencyKey: String) = call(
        Endpoints.runAction,
        mapOf("slug" to app.name),
        body = json(request),
        idempotencyKey = idempotencyKey,
        timeoutMs = ACTION_TIMEOUT_MS,
    )

    private suspend fun <R> call(
        endpoint: Endpoint<R>,
        values: Map<String, String> = emptyMap(),
        query: Map<String, Any?> = emptyMap(),
        body: String? = null,
        idempotencyKey: String? = null,
        timeoutMs: Long? = null,
    ): R {
        val path = values.entries.fold(endpoint.path) { path, (name, value) ->
            path.replace("{$name}", value.encodeURLPathPart())
        }
        val answer = send(HttpMethod.parse(endpoint.method), path, query, body, idempotencyKey, timeoutMs = timeoutMs)
        return try {
            HqJson.decodeFromString(endpoint.response, answer.body)
        } catch (e: SerializationException) {
            throw HqException.Unreadable(e)
        }
    }

    /** A sign-in call: a browser-like `Origin` and, between the two steps, the cookie. */
    internal suspend fun auth(path: String, body: String, cookie: String? = null): Answer {
        val extra = buildMap {
            put(HttpHeaders.Origin, base)
            if (cookie != null) put(HttpHeaders.Cookie, cookie)
        }
        // The code step must go without a token: the server refuses it to someone signed in.
        return send(HttpMethod.Post, path, body = body, headers = extra, withToken = path.endsWith("/sign-out"))
    }

    private suspend fun send(
        method: HttpMethod,
        path: String,
        query: Map<String, Any?> = emptyMap(),
        body: String? = null,
        idempotencyKey: String? = null,
        headers: Map<String, String> = emptyMap(),
        withToken: Boolean = true,
        timeoutMs: Long? = null,
    ): Answer {
        val read = method == HttpMethod.Get
        val token = if (withToken) tokens.token() else null
        val key = if (read) null else idempotencyKey ?: UUID.randomUUID().toString()
        var again = read
        while (true) {
            val (status, answer) = try {
                val response = http.request(base + path) {
                    this.method = method
                    timeoutMs?.let {
                        timeout {
                            requestTimeoutMillis = it
                            socketTimeoutMillis = it
                        }
                    }
                    header(HttpHeaders.UserAgent, client.userAgent)
                    header("X-App-Version", client.versionCode)
                    token?.let { header(HttpHeaders.Authorization, "Bearer $it") }
                    key?.let { header("Idempotency-Key", it) }
                    headers.forEach { (name, value) -> header(name, value) }
                    query.forEach { (name, value) -> parameter(name, value) }
                    body?.let { setBody(TextContent(it, ContentType.Application.Json)) }
                }
                response.status.value to Answer(response.headers, response.bodyAsText())
            } catch (e: IOException) {
                onBroken()
                if (again) {
                    again = false
                    continue
                }
                throw HqException.Unreachable(e)
            }
            if (status in 200..299) return answer
            if (again && status in setOf(500, 502, 503, 504)) {
                again = false
                continue
            }
            val refused = refusal(status, answer)
            if (status == 401 && token != null) tokens.expire(token)
            if (status == 426 || refused.code == ErrorCode.upgrade_required) onUpgradeRequired()
            throw refused
        }
    }

    @Serializable
    private class Wire(val error: Detail) {
        @Serializable
        class Detail(val code: String, val message: String, val field: String? = null)
    }

    private fun refusal(status: Int, answer: Answer): HqException.Refused {
        // A proxy in between may answer with a page instead of the error shape.
        val detail = runCatching { HqJson.decodeFromString<Wire>(answer.body).error }.getOrNull()
        return HqException.Refused(
            status = status,
            code = ErrorCode.entries.find { it.name == detail?.code },
            message = detail?.message ?: "HTTP $status",
            field = detail?.field,
            retryAfterSeconds = answer.headers[HttpHeaders.RetryAfter]?.toIntOrNull(),
        )
    }

    private inline fun <reified B> json(body: B): String = HqJson.encodeToString(serializer<B>(), body)

    private companion object {
        /** Longer than hq itself waits for the app: checking the name, then the action. */
        const val ACTION_TIMEOUT_MS = 45_000L

        /** A download may take long, but not without a byte. */
        const val DOWNLOAD_SILENCE_MS = 20_000L
    }

    private fun wire(state: StoryState) = HqJson.encodeToString(StoryState.serializer(), state).trim('"')
}
