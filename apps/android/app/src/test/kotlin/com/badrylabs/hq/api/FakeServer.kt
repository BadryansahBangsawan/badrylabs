package com.badrylabs.hq.api

import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.client.request.HttpRequestData
import io.ktor.client.request.HttpResponseData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headers

/** A token in memory. */
class FakeTokens(var current: String? = null) : Tokens {
    val expired = mutableListOf<String>()
    override suspend fun token() = current
    override suspend fun expire(token: String) {
        expired += token
        if (current == token) current = null
    }
}

/** A server that records what it was asked and answers as the test says. */
class FakeServer(private val answer: suspend MockRequestHandleScope.(HttpRequestData) -> HttpResponseData) {
    val requests = mutableListOf<HttpRequestData>()
    val bodies = mutableListOf<String>()
    val engine = MockEngine { request ->
        requests += request
        bodies += request.body.toByteArray().decodeToString()
        answer(request)
    }
}

fun MockRequestHandleScope.json(body: String, status: Int = 200, vararg extra: Pair<String, String>) = respond(
    body,
    HttpStatusCode.fromValue(status),
    headers {
        append(HttpHeaders.ContentType, "application/json")
        extra.forEach { (name, value) -> append(name, value) }
    },
)

fun error(code: String, message: String = "x", field: String? = null): String {
    val named = field?.let { ""","field":"$it"""" }.orEmpty()
    return """{"error":{"code":"$code","message":"$message"$named}}"""
}

const val ALERTS = """{"open":[],"closed":[]}"""

fun api(server: FakeServer, tokens: Tokens = FakeTokens("tok"), onUpgrade: () -> Unit = {}) =
    HqApi(server.engine, "https://hq.test/", ClientInfo("test-agent", 7), tokens, onUpgrade)
