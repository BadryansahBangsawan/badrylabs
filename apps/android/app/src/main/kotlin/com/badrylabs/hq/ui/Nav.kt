package com.badrylabs.hq.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.control.Filter
import com.badrylabs.hq.control.Shelf
import com.badrylabs.hq.nav.Destination
import kotlinx.serialization.Serializable

/** The places of the dock, in the order of the drawing. */
val PLACES = listOf(
    Destination.Overview,
    Destination.Users,
    Destination.Announcements,
    Destination.History,
    Destination.Stories,
)

val PERIODS = listOf(7, 30, 90)

/**
 * Where the owner is: a place of the dock, the app chosen above it, and what was opened on top.
 * Back closes what is on top, then goes to Aktivitas, then to all apps, then leaves.
 */
@Stable
class Nav(place: Destination = Destination.Overview, app: AppSlug? = null, days: Int = 30, shelf: Shelf = Shelf.People, asides: List<Destination> = emptyList()) {
    var place by mutableStateOf(place)
        private set
    var app by mutableStateOf(app)
    var days by mutableIntStateOf(days)

    /** What `Pengguna` lists. */
    var shelf by mutableStateOf(shelf)
    val asides = mutableStateListOf<Destination>().apply { addAll(asides) }

    /** What lies under the dock, the lowest first. */
    val steps: List<Destination>
        get() = listOfNotNull(Destination.Overview, app?.let(Destination::App), place.takeIf { it != Destination.Overview })

    fun stepBack() {
        if (place != Destination.Overview) place = Destination.Overview else app = null
    }

    fun go(to: Destination) {
        asides.clear()
        place = to
    }

    /** What the list is asked to show, until it does; also when it was there already. */
    var filter by mutableStateOf<Filter?>(null)

    /** The people or businesses of [app], cut down to those a number on its page was about. */
    fun list(app: AppSlug, shelf: Shelf, filter: Filter = Filter.All) {
        this.app = app
        this.shelf = shelf
        this.filter = filter
        go(Destination.Users)
    }

    /**
     * On top of what is there; a second tap does not open it twice. A detail that is opened from a
     * list beside another detail takes its place, so back closes it at once.
     */
    fun open(aside: Destination) {
        val last = asides.lastOrNull()
        if (last == aside) return
        if (last != null && last.isDetail && aside.isDetail) asides[asides.lastIndex] = aside else asides += aside
    }

    /** The place or list that [detail] is a row of, when that is what [below] shows. */
    fun isListOf(below: Destination?, detail: Destination): Boolean = when (detail) {
        is Destination.Story -> below == null && place == Destination.Stories
        is Destination.Business -> below == null && place == Destination.Users
        is Destination.Person -> if (below == null) place == Destination.Users else below is Destination.BusinessPeople
        else -> false
    }

    fun close(aside: Destination) {
        asides.remove(aside)
    }

    /** What a link names, with the way back that belongs to it. */
    fun follow(stack: List<Destination>) {
        asides.clear()
        place = Destination.Overview
        app = null
        for (step in stack) {
            when (step) {
                in PLACES -> place = step
                is Destination.App -> app = step.slug
                else -> {
                    if (step is Destination.Business) shelf = Shelf.Businesses
                    if (step is Destination.Person) shelf = Shelf.People
                    asides += step
                }
            }
        }
    }

    @Serializable
    private data class Saved(val place: Destination, val app: AppSlug?, val days: Int, val shelf: Shelf, val asides: List<Destination>)

    companion object {
        val Saver = Saver<Nav, String>(
            { HqJson.encodeToString(Saved.serializer(), Saved(it.place, it.app, it.days, it.shelf, it.asides.toList())) },
            { text -> HqJson.decodeFromString(Saved.serializer(), text).let { Nav(it.place, it.app, it.days, it.shelf, it.asides) } },
        )
    }
}

private val Destination.isDetail get() = this is Destination.Story || this is Destination.Person || this is Destination.Business

@Composable
fun rememberNav(): Nav = rememberSaveable(saver = Nav.Saver) { Nav() }
