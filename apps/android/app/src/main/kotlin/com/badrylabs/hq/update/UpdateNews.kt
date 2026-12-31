package com.badrylabs.hq.update

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import androidx.compose.ui.graphics.toArgb
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import com.badrylabs.hq.BuildConfig
import com.badrylabs.hq.HqApp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AndroidRelease
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.BrandInk
import com.badrylabs.hq.ui.inAppLanguage

/** Tells outside the app that a new version is there, and that it has arrived. */
class UpdateNews(private val context: Context, private val store: SharedPreferences) {
    /** Once for each version, however often it is found. */
    fun offer(release: AndroidRelease) {
        if (store.getLong(OFFERED, 0) >= release.versionCode) return
        val words = context.inAppLanguage()
        val shown = show(words.getString(R.string.update_there, release.versionName), release.notes.of(words).first(), Destination.Update)
        if (shown) store.edit { putLong(OFFERED, release.versionCode) }
    }

    /** Written at once: the phone closes the app in the middle of what follows. */
    fun handedOver(yes: Boolean) = store.edit(commit = true) { putBoolean(HANDED_OVER, yes) }

    /** After the owner's own tap on `Pasang`; a version that came by cable needs no word. */
    fun arrived(versionName: String) {
        if (!store.getBoolean(HANDED_OVER, false)) return
        handedOver(false)
        val words = context.inAppLanguage()
        show(words.getString(R.string.update_arrived, versionName), words.getString(R.string.update_arrived_text), Destination.Overview)
    }

    private fun show(title: String, text: String, to: Destination): Boolean {
        // The permission exists from Android 13 on.
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        context.getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CHANNEL, context.getString(R.string.channel_updates), NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(context, 0, DeepLink.intent(context, to), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        NotificationManagerCompat.from(context).notify(
            CHANNEL, 0,
            NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(BrandInk.toArgb())
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(open)
                .setAutoCancel(true)
                .build(),
        )
        return true
    }

    private companion object {
        const val CHANNEL = "updates"
        const val OFFERED = "offered"
        const val HANDED_OVER = "handedOver"
    }
}

/** The lines in the language of the app. */
fun AndroidRelease.Notes.of(context: Context): List<String> =
    if (context.resources.configuration.locales[0].language == "en") en else id

/** The first thing a new version does, before anybody opens it. */
class ReplacedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) (context.applicationContext as HqApp).updateNews.arrived(BuildConfig.VERSION_NAME)
    }
}
