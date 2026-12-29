package com.badrylabs.hq.api

import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test

class ConnectionsTest {
    private val door = ServerSocket(0, 10, InetAddress.getLoopbackAddress())
    private val opened = AtomicInteger()

    /** The first two answers wait for each other, so that they take two connections. */
    private val both = CyclicBarrier(2)

    /** Answers once per connection, and hangs up at the second question without a word. */
    private fun serve() = thread(isDaemon = true) {
        while (true) {
            val socket = runCatching { door.accept() }.getOrNull() ?: break
            val number = opened.incrementAndGet()
            thread(isDaemon = true) {
                socket.use {
                    val lines = it.getInputStream().bufferedReader()
                    while (!lines.readLine().isNullOrEmpty()) Unit
                    if (number <= 2) both.await()
                    val head = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${ALERTS.toByteArray().size}\r\n\r\n"
                    it.getOutputStream().apply { write((head + ALERTS).toByteArray()) }.flush()
                    lines.readLine()
                }
            }
        }
    }

    @After
    fun close() = door.close()

    @Test
    fun `a read gets through when every open connection is dead`() = runBlocking {
        serve()
        val connections = Connections()
        val api = HqApi(
            connections.engine(),
            "http://localhost:${door.localPort}",
            ClientInfo("test-agent", 7),
            FakeTokens("tok"),
            onBroken = connections::drop,
        )
        listOf(async(Dispatchers.IO) { api.alerts() }, async(Dispatchers.IO) { api.alerts() }).awaitAll()
        api.alerts()
        assertEquals(3, opened.get())
    }
}
