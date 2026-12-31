package com.badrylabs.hq.data

import com.badrylabs.hq.api.Alerts
import com.badrylabs.hq.api.AppDetails
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HistoryItem
import com.badrylabs.hq.api.HistoryPage
import com.badrylabs.hq.api.HqApi
import com.badrylabs.hq.api.Overview
import com.badrylabs.hq.api.Settings
import com.badrylabs.hq.api.SignedInDevices
import com.badrylabs.hq.api.Site
import com.badrylabs.hq.api.StoriesPage
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.api.StoryState
import kotlinx.serialization.KSerializer

/**
 * What one screen shows: where it is kept and how it is fetched. The users and organizations of the
 * apps have no screen here, so they cannot reach the disk.
 */
class Screen<T>(
    val key: String,
    val serializer: KSerializer<T>,
    val fetch: suspend (HqApi) -> T,
    /** What of the answer may be stored. */
    val keep: (T) -> T = { it },
)

object Screens {
    fun overview(app: AppSlug? = null, days: Int = 30) =
        Screen("overview:${app?.name.orEmpty()}:$days", Overview.serializer(), { it.overview(days, app) })

    /** What takes a second read: the app itself or GitHub, and the site. */
    fun details(app: AppSlug) = Screen("details:${app.name}", AppDetails.serializer(), { it.appDetails(app) })

    /** As many stories as there are apps beside them. */
    const val STORIES_PER_PAGE = 5

    fun stories(state: StoryState? = null, page: Int = 1) = Screen(
        "stories:${state?.name.orEmpty()}:$page",
        StoriesPage.serializer(),
        { it.stories(state, page, STORIES_PER_PAGE) },
    )

    fun story(id: String) = Screen("story:$id", Story.serializer(), { it.story(id) })

    val site = Screen("site", Site.serializer(), { it.site() })

    val alerts = Screen("alerts", Alerts.serializer(), { it.alerts() })

    /** Who an action was done to may be a user of an app, so that is not kept. */
    val history = Screen("history", HistoryPage.serializer(), { it.history() }, { page ->
        page.copy(items = page.items.map(::withoutTarget))
    })

    val settings = Screen("settings", Settings.serializer(), { it.settings() })

    val devices = Screen("devices", SignedInDevices.serializer(), { it.sessions() })

    private fun withoutTarget(item: HistoryItem) =
        if (item.source == HistoryItem.Source.audit) item.copy(target = null, label = null, announcement = null) else item
}
