package com.badrylabs.hq.ui

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.badrylabs.hq.api.HqException

/** One thing a form sends, never twice at once, and why it was refused. */
@Stable
class Attempt(private val start: (suspend () -> Unit) -> Unit) {
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<HqException?>(null)
        private set

    fun run(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = null
        start {
            try {
                block()
            } catch (e: HqException) {
                error = e
            } finally {
                busy = false
            }
        }
    }

    /** The owner is typing: what was wrong is being put right. */
    fun forget() {
        if (!busy) error = null
    }
}
