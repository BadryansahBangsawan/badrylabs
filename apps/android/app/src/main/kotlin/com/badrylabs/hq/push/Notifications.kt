package com.badrylabs.hq.push

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.badrylabs.hq.R
import com.badrylabs.hq.nav.DeepLink

object Notifications {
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

    fun show(context: Context, notice: Notice) {
        val allowed = ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
        // The permission exists from Android 13 on.
        if (android.os.Build.VERSION.SDK_INT >= 33 && allowed != PackageManager.PERMISSION_GRANTED) return
        // The link is the data of the intent, so two notices never share one pending intent.
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)!!
            .setData(DeepLink.of(notice.destination))
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val tap = PendingIntent.getActivity(
            context, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val notification = NotificationCompat.Builder(context, notice.channel.id)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(notice.title)
            .setContentText(notice.body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(notice.body))
            .setContentIntent(tap)
            .setAutoCancel(true)
            .build()
        NotificationManagerCompat.from(context).notify(notice.tag, 0, notification)
    }

    fun clear(context: Context) = NotificationManagerCompat.from(context).cancelAll()
}
