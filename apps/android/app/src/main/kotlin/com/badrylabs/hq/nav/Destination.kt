package com.badrylabs.hq.nav

import android.net.Uri
import androidx.core.net.toUri
import androidx.navigation3.runtime.NavKey
import com.badrylabs.hq.api.AppSlug
import kotlinx.serialization.Serializable

/** Every place of the app that has a back step of its own. The screens are Navigation 3 entries for these. */
@Serializable
sealed interface Destination : NavKey {
    /** `aktivitas` */
    @Serializable data object Overview : Destination

    /** `satu-app` */
    @Serializable data class App(val slug: AppSlug) : Destination

    /** `peringatan` */
    @Serializable data object Alerts : Destination

    /** `server-mati` */
    @Serializable data class ServerDown(val slug: AppSlug, val alertId: String?) : Destination

    @Serializable data object Stories : Destination

    @Serializable data class Story(val id: String) : Destination

    /** `ubah-aplikasi-di-situs` */
    @Serializable data class EditApp(val slug: AppSlug) : Destination

    @Serializable data object History : Destination

    @Serializable data object Users : Destination

    @Serializable data object Announcements : Destination

    @Serializable data object Settings : Destination
}

/** `badrylabs-hq://open/<place>/<value>` */
object DeepLink {
    private const val BASE = "badrylabs-hq://open"

    fun of(destination: Destination): Uri {
        val path = when (destination) {
            Destination.Overview -> listOf("overview")
            is Destination.App -> listOf("app", destination.slug.name)
            Destination.Alerts -> listOf("alerts")
            is Destination.ServerDown -> listOfNotNull("down", destination.slug.name, destination.alertId)
            Destination.Stories -> listOf("stories")
            is Destination.Story -> listOf("story", destination.id)
            is Destination.EditApp -> listOf("edit", destination.slug.name)
            Destination.History -> listOf("history")
            Destination.Users -> listOf("users")
            Destination.Announcements -> listOf("announcements")
            Destination.Settings -> listOf("settings")
        }
        return BASE.toUri().buildUpon().apply { path.forEach(::appendPath) }.build()
    }

    /** The back stack that leads to what [uri] names; anything unknown opens the start. */
    fun backStack(uri: Uri?): List<Destination> {
        val start = listOf<Destination>(Destination.Overview)
        if (uri == null || "${uri.scheme}://${uri.authority}" != BASE) return start
        val segments = uri.pathSegments
        val value = segments.getOrNull(1)
        val slug = AppSlug.entries.find { it.name == value }
        return start + when (segments.firstOrNull()) {
            "app" -> listOfNotNull(slug?.let(Destination::App))
            "alerts" -> listOf(Destination.Alerts)
            "down" -> listOfNotNull(Destination.Alerts, slug?.let { Destination.ServerDown(it, segments.getOrNull(2)) })
            "stories" -> listOf(Destination.Stories)
            "story" -> listOfNotNull(Destination.Stories, value?.let(Destination::Story))
            "edit" -> listOfNotNull(Destination.Stories, slug?.let(Destination::EditApp))
            "history" -> listOf(Destination.History)
            "users" -> listOf(Destination.Users)
            "announcements" -> listOf(Destination.Announcements)
            "settings" -> listOf(Destination.Settings)
            else -> emptyList()
        }
    }
}
