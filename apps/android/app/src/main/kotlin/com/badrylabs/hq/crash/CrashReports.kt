package com.badrylabs.hq.crash

import android.content.Context
import com.badrylabs.hq.api.HqException
import com.google.firebase.FirebaseApp

/**
 * Crashlytics takes its reports from the handler of uncaught exceptions. Without
 * `google-services.json` there is no Firebase and nothing is changed; whether anything is sent is
 * decided by `firebase_crashlytics_collection_enabled` in the manifest.
 */
object CrashReports {
    fun start(context: Context) {
        if (FirebaseApp.getApps(context).isEmpty()) return
        Thread.setDefaultUncaughtExceptionHandler(Cleaner(Thread.getDefaultUncaughtExceptionHandler() ?: return))
    }
}

/** Hands on where the app crashed, never what it was working on. */
class Cleaner(private val next: Thread.UncaughtExceptionHandler) : Thread.UncaughtExceptionHandler {
    override fun uncaughtException(thread: Thread, error: Throwable) = next.uncaughtException(thread, Crash.of(error))
}

/**
 * The kind of an exception and the places in the code. Its own message is left out, whatever it is:
 * messages quote answers of the server, addresses and what somebody typed.
 */
class Crash private constructor(kind: String, cause: Crash?) : RuntimeException(kind, cause, false, true) {
    companion object {
        /** More causes than this are a circle. */
        private const val DEEPEST = 8

        fun of(error: Throwable): Crash = of(error, DEEPEST)

        private fun of(error: Throwable, left: Int): Crash {
            val cause = error.cause.takeUnless { left == 0 || error is HqException }
            return Crash(error.javaClass.name, cause?.let { of(it, left - 1) }).apply { stackTrace = error.stackTrace }
        }
    }
}
