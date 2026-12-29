package com.badrylabs.hq.push

import com.badrylabs.hq.auth.SessionStore
import com.badrylabs.hq.work.RefreshSchedule
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.runBlocking

interface PushHost {
    val session: SessionStore
    val push: PushRegistration
}

class PushService : FirebaseMessagingService() {
    private val host get() = applicationContext as PushHost

    // Both run on a background thread of the service, which may end when they return.
    override fun onNewToken(token: String) = runBlocking {
        if (host.session.token() != null) host.push.register(token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // A push that was on its way while signing out shows nothing.
        if (runBlocking { host.session.token() } == null) return
        Notice.from(message.data)?.let { Notifications.show(this, it) }
        RefreshSchedule.now(this)
    }
}
