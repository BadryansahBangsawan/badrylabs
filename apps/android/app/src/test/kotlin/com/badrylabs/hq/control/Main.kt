package com.badrylabs.hq.control

import java.util.concurrent.Executors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExecutorCoroutineDispatcher
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.rules.ExternalResource

/** One thread that stands for the phone's main thread, so that models run as they do on it. */
@OptIn(ExperimentalCoroutinesApi::class)
class MainThread : ExternalResource() {
    private lateinit var thread: ExecutorCoroutineDispatcher

    override fun before() {
        thread = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
        Dispatchers.setMain(thread)
    }

    override fun after() {
        Dispatchers.resetMain()
        thread.close()
    }

    fun <T> run(block: () -> T): T = runBlocking(thread) { block() }

    /** Waits until it is so. */
    fun until(what: String, so: () -> Boolean) {
        val end = System.nanoTime() + 5_000_000_000
        while (!run(so)) {
            if (System.nanoTime() > end) throw AssertionError("not in 5 s: $what")
            Thread.sleep(5)
        }
    }
}
