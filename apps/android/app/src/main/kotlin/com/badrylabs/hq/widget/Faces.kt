package com.badrylabs.hq.widget

import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.DayValue
import com.badrylabs.hq.api.Overview
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.data.Stored
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.downSince
import com.badrylabs.hq.ui.lineOf
import com.badrylabs.hq.ui.millis

/** What a widget has to show. */
sealed interface Face<out T> {
    data object SignedOut : Face<Nothing>

    /** Signed in, and nothing has arrived yet. */
    data object Waiting : Face<Nothing>

    /** [old]: two refreshes were missed, so [value] says nothing about now any more. */
    data class Of<T>(val value: T, val at: Long, val old: Boolean) : Face<T>
}

private const val OLD_MS = 60 * 60 * 1000L

fun <S, T> faceOf(signedIn: Boolean, stored: Stored<S>?, now: Long, read: (S) -> T): Face<T> = when {
    !signedIn -> Face.SignedOut
    stored == null -> Face.Waiting
    else -> Face.Of(read(stored.value), stored.at, now - stored.at > OLD_MS)
}

data class Week(val active: Long?, val line: List<DayValue>)

fun weekOf(overview: Overview) =
    Week(overview.headline.activeThisWeek, lineOf(overview.line, overview.days, millis(overview.generatedAt)))

sealed interface Status {
    val destination: Destination

    data class Running(val checkedAt: Long) : Status {
        override val destination get() = Destination.Alerts
    }

    data class Down(val slug: AppSlug, val name: String, val since: Long) : Status {
        override val destination get() = Destination.ServerDown(slug, null)
    }

    /** More than one is down, since the first of them. */
    data class SeveralDown(val count: Int, val since: Long) : Status {
        override val destination get() = Destination.Alerts
    }

    /** Nobody has looked at these yet. */
    data class Unchecked(val names: List<String>) : Status {
        override val destination get() = Destination.Alerts
    }
}

fun statusOf(overview: Overview): Status {
    val released = overview.apps.filter { it.status != OverviewApp.Status.unreleased }
    val down = released.filter { it.status == OverviewApp.Status.down }
    val unknown = released.filter { it.status == OverviewApp.Status.unknown }
    val since = down.minOfOrNull { millis(downSince(overview, it)) }
    return when {
        down.size == 1 -> Status.Down(down[0].slug, down[0].name, since!!)
        since != null -> Status.SeveralDown(down.size, since)
        unknown.isNotEmpty() || released.isEmpty() -> Status.Unchecked(unknown.map { it.name })
        else -> Status.Running(released.mapNotNull { it.checkedAt }.maxOfOrNull(::millis) ?: millis(overview.generatedAt))
    }
}
