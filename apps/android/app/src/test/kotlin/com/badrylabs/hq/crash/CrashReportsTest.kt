package com.badrylabs.hq.crash

import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.Story
import java.io.IOException
import java.io.PrintWriter
import java.io.StringWriter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Every name in it is made up. */
class CrashReportsTest {
    private val secrets = listOf(
        "Rina Lestari", "rina@contoh.id", "6281200000001", "Butuh stok yang nyambung", "tok_rahasia_123",
        "cari-si-rina", "/api/v1/apps/catatkerja/accounts?q=",
    )

    /** All that a report can be made of: the class, the message and the lines of every cause. */
    private fun reported(error: Throwable): String {
        var got: Throwable? = null
        Cleaner { _, clean -> got = clean }.uncaughtException(Thread.currentThread(), error)
        return StringWriter().also { got!!.printStackTrace(PrintWriter(it)) }.toString()
    }

    private fun assertClean(report: String) {
        for (secret in secrets) assertFalse("\"$secret\" in $report", secret in report)
    }

    private val address = "https://hq.badrylabs.com/api/v1/apps/catatkerja/accounts?q=cari-si-rina"

    @Test
    fun `no message of any cause gets out, only kinds and places`() {
        val error = IllegalStateException(
            "Rina Lestari <rina@contoh.id> 6281200000001",
            IllegalArgumentException("Bearer tok_rahasia_123", IOException("GET $address")),
        ).apply { addSuppressed(RuntimeException("Butuh stok yang nyambung")) }
        val report = reported(error)
        assertClean(report)
        for (kind in listOf("java.lang.IllegalStateException", "java.lang.IllegalArgumentException", "java.io.IOException")) assertTrue(kind in report)
        assertTrue("where it happened", "CrashReportsTest" in report)
    }

    @Test
    fun `an answer that cannot be read is not quoted`() {
        val body = """{"id":"s1","name":"Rina Lestari","contact":"rina@contoh.id","text":"Butuh stok yang nyambung"}"""
        val error = runCatching { HqJson.decodeFromString<Story>(body.dropLast(1)) }.exceptionOrNull()!!
        assertTrue("the test needs a message that quotes", "Rina Lestari" in error.message.orEmpty())
        assertClean(reported(error))
    }

    @Test
    fun `the causes of a failed call are not even named`() {
        for (error in listOf(HqException.Unreachable(IOException("GET $address")), HqException.Unreadable(IOException(address)))) {
            val report = reported(RuntimeException(error))
            assertClean(report)
            assertTrue(error.javaClass.name in report)
            assertFalse("java.io.IOException" in report)
        }
        assertClean(reported(HqException.Refused(422, null, "Rina Lestari sudah nonaktif")))
    }

    @Test
    fun `causes in a circle come to an end`() {
        val first = RuntimeException("a")
        val second = RuntimeException("b", first)
        first.initCause(second)
        assertTrue(reported(first).isNotEmpty())
    }

    @Test
    fun `the lines of the crash stay as they were`() {
        val error = IllegalStateException("x")
        assertEquals(error.stackTrace.toList(), Crash.of(error).stackTrace.toList())
        assertNull(Crash.of(error).cause)
    }
}
