package com.badrylabs.hq.push

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.compose.ui.graphics.toArgb
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.os.bundleOf
import androidx.core.net.toUri
import com.badrylabs.hq.R
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.auth.SessionStore
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.BrandInk
import com.badrylabs.hq.ui.Pen
import com.badrylabs.hq.ui.Say
import com.badrylabs.hq.ui.answerLink
import com.badrylabs.hq.ui.inAppLanguage
import com.badrylabs.hq.ui.title
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** What a notification says and offers. The phone draws it with its own template. */
class Notifications(
    private val context: Context,
    private val session: SessionStore,
    val mutes: Mutes,
    /** A story the phone has stored, or `null`. */
    private val story: suspend (id: String) -> Story?,
) {
    private val shown = NotificationManagerCompat.from(context)

    /** A push that was on its way while signing out shows nothing. */
    suspend fun arrive(data: Map<String, String>, at: Long) = show(data, at, again = false)

    /** Starts an hour without sound for the app that [data] is about, and says so in its place. */
    suspend fun mute(data: Map<String, String>, at: Long) {
        mutes.mute(Notice.from(data)?.app ?: return)
        show(data, at, again = true)
    }

    /** A push about a story comes before the story itself. Once that is stored, its notice shows who and what. */
    suspend fun fillStories() {
        for (each in context.getSystemService(NotificationManager::class.java).activeNotifications) {
            val extras = each.notification.extras
            if (!extras.getBoolean(UNFILLED)) continue
            val data = extras.getBundle(DATA)?.toMap() ?: continue
            if (story(data["storyId"] ?: continue) != null) show(data, each.notification.`when`, again = true)
        }
    }

    fun clear() = shown.cancelAll()

    private suspend fun show(data: Map<String, String>, at: Long, again: Boolean) {
        // The permission exists from Android 13 on.
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val token = session.token() ?: return
        val notice = Notice.from(data) ?: return
        val story = notice.storyId?.let { story(it) }
        session.whileCurrent(token) { shown.notify(notice.tag, 0, build(notice, data, story, at, again)) }
    }

    private fun build(notice: Notice, data: Map<String, String>, story: Story?, at: Long, again: Boolean) = with(context.inAppLanguage()) {
        val mutedUntil = mutes.until(notice.app)
        val down = notice.app != null && notice.channel == Channel.Server && !notice.over
        val title = story?.name ?: if (down) getString(R.string.app_is_down, notice.app.title) else notice.title
        val silence = mutedUntil?.let { getString(R.string.notice_muted_until, Say(resources).clock(it)) }
        val body = listOfNotNull(silence, story?.text ?: notice.body).joinToString(" · ")
        base(notice, at)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setLargeIcon(Pen.tile(notice.app, (LOGO_DP * resources.displayMetrics.density).toInt()))
            .setContentIntent(open(notice.destination))
            .setSilent(again || mutedUntil != null)
            .addExtras(bundleOf(DATA to data.toBundle(), UNFILLED to (notice.storyId != null && story == null)))
            .apply {
                when {
                    down -> {
                        addAction(0, getString(R.string.notice_look), open(notice.destination))
                        addAction(0, getString(R.string.notice_mute), mute(notice, data, at))
                    }
                    notice.storyId != null -> {
                        // The app sends the answer, so it asks for the finger first and marks the story as answered.
                        story?.let { answerLink(it, "", "") }?.let {
                            val label = if (it.byMail) R.string.notice_answer_email else R.string.notice_answer_whatsapp
                            addAction(0, getString(label), open(Destination.Story(story.id, answer = true)))
                        }
                        addAction(0, getString(R.string.notice_open), open(notice.destination))
                    }
                }
                if (notice.personal) {
                    setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                    setPublicVersion(base(notice, at).setContentTitle(getString(notice.channel.label)).build())
                }
            }
            .build()
    }

    private fun base(notice: Notice, at: Long) = NotificationCompat.Builder(context, notice.channel.id)
        .setSmallIcon(R.drawable.ic_notification)
        .setColor(BrandInk.toArgb())
        // Each stands alone: two in one bundle would hide their logos and buttons.
        .setGroup(notice.tag)
        .setWhen(at)
        .setShowWhen(true)
        .setAutoCancel(true)

    // The link is the data of the intent, so two notices never share one pending intent.
    private fun open(to: Destination) = PendingIntent.getActivity(context, 0, DeepLink.intent(context, to), FLAGS)

    private fun mute(notice: Notice, data: Map<String, String>, at: Long): PendingIntent {
        val intent = Intent(context, MuteReceiver::class.java)
            .setData("badrylabs-hq://mute".toUri().buildUpon().appendPath(notice.tag).build())
            .putExtra(DATA, data.toBundle())
            .putExtra(AT, at)
        return PendingIntent.getBroadcast(context, 0, intent, FLAGS)
    }

    companion object {
        private const val LOGO_DP = 48
        private const val DATA = "com.badrylabs.hq.data"
        private const val UNFILLED = "com.badrylabs.hq.unfilled"
        private const val AT = "com.badrylabs.hq.at"
        private const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

        fun createChannels(context: Context) {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannels(
                Channel.entries.map {
                    val importance =
                        if (it.urgent) NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_DEFAULT
                    NotificationChannel(it.id, context.getString(it.label), importance)
                },
            )
        }

        internal fun readMute(intent: Intent): Pair<Map<String, String>, Long>? =
            intent.getBundleExtra(DATA)?.let { it.toMap() to intent.getLongExtra(AT, 0) }

        private fun Map<String, String>.toBundle() = Bundle().also { for ((key, value) in this) it.putString(key, value) }

        private fun Bundle.toMap(): Map<String, String> =
            keySet().mapNotNull { key -> getString(key)?.let { key to it } }.toMap()
    }
}

/** `Diamkan 1 jam` on a notification. It opens nothing, so nothing is shown in front of the lock. */
class MuteReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val (data, at) = Notifications.readMute(intent) ?: return
        val pending = goAsync()
        CoroutineScope(Dispatchers.Default).launch {
            try {
                (context.applicationContext as PushHost).notifications.mute(data, at)
            } finally {
                pending.finish()
            }
        }
    }
}
