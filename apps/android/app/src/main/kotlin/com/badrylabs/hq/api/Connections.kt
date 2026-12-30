package com.badrylabs.hq.api

import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.engine.okhttp.OkHttp
import okhttp3.ConnectionPool

/** The open connections to hq, reused from call to call. */
class Connections {
    private val pool = ConnectionPool()

    // OkHttp would repeat a write by itself after a dropped connection.
    fun engine(): HttpClientEngine = OkHttp.create {
        config {
            retryOnConnectionFailure(false)
            connectionPool(pool)
        }
    }

    /** Lets go of the ones nobody uses: when one turned out dead, those beside it often are too. */
    fun drop() = pool.evictAll()
}
