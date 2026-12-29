package com.badrylabs.hq.update

import java.io.IOException
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VersionCheckTest {
    @Test
    fun `a newer build in the store means this one must update`() = runTest {
        val check = VersionCheck(3) { 4 }
        assertFalse(check.state.value.mustUpdate)
        check.check()
        assertEquals(VersionState(installed = 3, newest = 4), check.state.value)
        assertTrue(check.state.value.mustUpdate)
    }

    @Test
    fun `the newest build, or a store that cannot say, asks for nothing`() = runTest {
        val newest = VersionCheck(3) { 3 }.also { it.check() }
        val unknown = VersionCheck(3) { throw IOException("not from Play") }.also { it.check() }
        assertFalse(newest.state.value.mustUpdate)
        assertFalse(unknown.state.value.mustUpdate)
    }

    @Test
    fun `a refusal by the server is enough on its own`() {
        val check = VersionCheck(3) { null }
        check.refusedByServer()
        assertTrue(check.state.value.mustUpdate)
    }
}
