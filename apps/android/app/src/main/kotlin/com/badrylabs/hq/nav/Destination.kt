package com.badrylabs.hq.nav

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.net.toUri
import androidx.navigation3.runtime.NavKey
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OpsAppSlug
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

    /** [answer] goes on to WhatsApp or the mail app, as its button does. */
    @Serializable data class Story(val id: String, val answer: Boolean = false) : Destination

    /** `ubah-aplikasi-di-situs` */
    @Serializable data class EditApp(val slug: AppSlug) : Destination

    @Serializable data object History : Destination

    @Serializable data object Users : Destination

    /** `detail-pengguna` */
    @Serializable data class Person(val app: OpsAppSlug, val id: String) : Destination

    /** `detail-usaha`. Only CatatKerja has businesses. */
    @Serializable data class Business(val id: String) : Destination

    /** The people of one business. */
    @Serializable data class BusinessPeople(val id: String) : Destination

    @Serializable data object Announcements : Destination

    /** An announcement to one business. */
    @Serializable data class Announce(val business: String) : Destination

    @Serializable data object Settings : Destination

    /** The next version of this app. */
    @Serializable data object Update : Destination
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
            is Destination.Story -> listOfNotNull("story", destination.id, "answer".takeIf { destination.answer })
            is Destination.EditApp -> listOf("edit", destination.slug.name)
            Destination.History -> listOf("history")
            Destination.Users -> listOf("users")
            is Destination.Person -> listOf("person", destination.app.name, destination.id)
            is Destination.Business -> listOf("business", destination.id)
            is Destination.BusinessPeople -> listOf("business", destination.id, "people")
            Destination.Announcements -> listOf("announcements")
            is Destination.Announce -> listOf("business", destination.business, "announce")
            Destination.Settings -> listOf("settings")
            Destination.Update -> listOf("update")
        }
        return BASE.toUri().buildUpon().apply { path.forEach(::appendPath) }.build()
    }

    /** Opens the app at [destination], in front of what it showed; a locked app asks for the finger first. */
    fun intent(context: Context, destination: Destination): Intent =
        context.packageManager.getLaunchIntentForPackage(context.packageName)!!
            .setData(of(destination))
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)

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
            "story" -> listOfNotNull(Destination.Stories, value?.let { Destination.Story(it, segments.getOrNull(2) == "answer") })
            "edit" -> listOfNotNull(Destination.Stories, slug?.let(Destination::EditApp))
            "history" -> listOf(Destination.History)
            "users" -> listOf(Destination.Users)
            "person" -> listOfNotNull(Destination.Users, person(value, segments.getOrNull(2)))
            "business" -> listOf(Destination.Users) + when {
                value == null -> emptyList()
                segments.getOrNull(2) == "people" -> listOf(Destination.Business(value), Destination.BusinessPeople(value))
                segments.getOrNull(2) == "announce" -> listOf(Destination.Business(value), Destination.Announce(value))
                else -> listOf(Destination.Business(value))
            }
            "announcements" -> listOf(Destination.Announcements)
            "settings" -> listOf(Destination.Settings)
            "update" -> listOf(Destination.Update)
            else -> emptyList()
        }
    }

    private fun person(app: String?, id: String?): Destination? {
        val slug = OpsAppSlug.entries.find { it.name == app } ?: return null
        return Destination.Person(slug, id ?: return null)
    }
}
