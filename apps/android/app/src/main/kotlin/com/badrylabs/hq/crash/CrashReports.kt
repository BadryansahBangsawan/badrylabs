package com.badrylabs.hq.crash

import com.badrylabs.hq.api.AndroidCrash
import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.api.HqJson
import java.io.File

/**
 * Tells hq that the app stopped by itself, so the owner hears of it like of every other error. The
 * report waits in [file] until the app is opened again; of several only the last is kept.
 *
 * It holds the kinds of the exceptions and a place in the code. Their messages stay here, whatever
 * they are: those quote answers of the server, addresses and what somebody typed.
 */
class CrashReports(private val file: File, private val versionName: String, private val android: Int) {
    fun watch() {
        val next = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            // Nothing here may stand in the way of the phone's own handling.
            runCatching { keep(error) }
            next?.uncaughtException(thread, error)
        }
    }

    fun keep(error: Throwable) = file.writeText(HqJson.encodeToString(of(error)))

    suspend fun send(report: suspend (AndroidCrash) -> Unit) {
        val crash = runCatching { HqJson.decodeFromString<AndroidCrash>(file.readText()) }.getOrNull()
        try {
            if (crash != null) report(crash)
        } catch (_: HqException.Unreachable) {
            // The next start tries again.
            return
        } catch (e: HqException) {
            // Too many reports or a fault of hq itself: also later. Else hq does not want this one.
            if (e is HqException.Refused && (e.status == 429 || e.status >= 500)) return
        }
        file.delete()
    }

    private fun of(error: Throwable): AndroidCrash {
        // The causes of a failed call say what was asked, and causes can go round in a circle.
        val chain = generateSequence(error) { if (it is HqException) null else it.cause }.take(DEEPEST).toList()
        val frames = chain.flatMap { it.stackTrace.asList() }
        val frame = frames.firstOrNull { it.className.startsWith(OWN) } ?: frames.firstOrNull()
        return AndroidCrash(
            kinds = chain.map { name(it.javaClass.name) },
            place = name(frame?.let { "${it.className}.${it.methodName}" } ?: "unknown"),
            line = (frame?.lineNumber ?: 0).coerceAtLeast(0).toLong(),
            versionName = versionName,
            android = android.toLong(),
        )
    }

    /** As the contract wants it. */
    private fun name(text: String) = text.replace(Regex("[^\\w.$<>-]"), "_").take(200)

    private companion object {
        const val DEEPEST = 4
        const val OWN = "com.badrylabs.hq."
    }
}
