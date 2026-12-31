package com.badrylabs.hq.update

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageInstaller.SessionParams
import android.content.pm.PackageManager
import android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES
import android.os.Build
import androidx.core.content.IntentCompat
import androidx.core.content.pm.PackageInfoCompat
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** The installer of the system. From Android 12 on an app may replace itself without another question. */
class PhoneInstaller(private val context: Context, private val news: UpdateNews) : Installer {
    private val packages: PackageManager get() = context.packageManager

    override fun allowed() = packages.canRequestPackageInstalls()

    override fun accepts(file: File, versionCode: Long): Boolean {
        // Android 10 reads who signed a file only when it is asked in the old way as well.
        @Suppress("DEPRECATION")
        val certificates = GET_SIGNING_CERTIFICATES or if (Build.VERSION.SDK_INT < 30) PackageManager.GET_SIGNATURES else 0
        val found = packages.getPackageArchiveInfo(file.path, certificates) ?: return false
        val mine = packages.getPackageInfo(context.packageName, GET_SIGNING_CERTIFICATES)
        val signers = { info: android.content.pm.PackageInfo -> info.signingInfo?.apkContentsSigners?.map { it.toCharsString() }?.toSet() }
        return found.packageName == context.packageName &&
            PackageInfoCompat.getLongVersionCode(found) == versionCode &&
            signers(found).let { !it.isNullOrEmpty() && it == signers(mine) }
    }

    override suspend fun install(file: File, onQuestion: (Intent) -> Unit): Trouble? {
        val installer = packages.packageInstaller
        val outcome = CompletableDeferred<Trouble?>()
        try {
            withContext(Dispatchers.IO) {
                // What an earlier try left behind keeps its room until it is let go.
                for (old in installer.mySessions) runCatching { installer.abandonSession(old.sessionId) }
                val parameters = SessionParams(SessionParams.MODE_FULL_INSTALL).apply {
                    setAppPackageName(context.packageName)
                    setSize(file.length())
                    if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(SessionParams.USER_ACTION_NOT_REQUIRED)
                }
                val id = installer.createSession(parameters)
                waiting = Waiting(id, onQuestion, outcome)
                installer.openSession(id).use { session ->
                    session.openWrite("app", 0, file.length()).use { out ->
                        file.inputStream().use { it.copyTo(out) }
                        session.fsync(out)
                    }
                    news.handedOver(true)
                    session.commit(answerTo(id).intentSender)
                }
            }
        } catch (_: IOException) {
            news.handedOver(false)
            return Trouble.NoRoom
        } catch (_: SecurityException) {
            news.handedOver(false)
            // With the permission it is a rule of the phone, and asking again would go round in a circle.
            return if (allowed()) Trouble.Blocked else Trouble.NotAllowed
        }
        return outcome.await().also { if (it != null) news.handedOver(false) }
    }

    /** Mutable, because the system writes its answer into it. It names our own receiver and nothing else. */
    private fun answerTo(session: Int) = PendingIntent.getBroadcast(
        context, session, Intent(context, InstallReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0,
    )

    internal class Waiting(val session: Int, val onQuestion: (Intent) -> Unit, val outcome: CompletableDeferred<Trouble?>)

    companion object {
        @Volatile private var waiting: Waiting? = null

        internal fun hear(answer: Intent) {
            val waiting = waiting?.takeIf { it.session == answer.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1) } ?: return
            val status = answer.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                IntentCompat.getParcelableExtra(answer, Intent.EXTRA_INTENT, Intent::class.java)?.let(waiting.onQuestion)
                return
            }
            waiting.outcome.complete(troubleOf(status))
        }

        internal fun troubleOf(status: Int): Trouble? = when (status) {
            PackageInstaller.STATUS_SUCCESS -> null
            PackageInstaller.STATUS_FAILURE_ABORTED -> Trouble.Declined
            PackageInstaller.STATUS_FAILURE_BLOCKED -> Trouble.Blocked
            PackageInstaller.STATUS_FAILURE_STORAGE -> Trouble.NoRoom
            PackageInstaller.STATUS_FAILURE_INVALID, PackageInstaller.STATUS_FAILURE_CONFLICT, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> Trouble.Damaged
            else -> Trouble.Failed
        }
    }
}

/** What the system says about an install. */
class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = PhoneInstaller.hear(intent)
}
