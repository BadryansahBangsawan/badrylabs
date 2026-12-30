package com.badrylabs.hq.push

import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.nav.Destination

/** One Android channel per kind, so each can be switched off on the phone. */
enum class Channel(val id: String, val label: Int, val urgent: Boolean) {
    Server("server", R.string.channel_server, true),
    Errors("errors", R.string.channel_errors, true),
    Quota("quota", R.string.channel_quota, false),
    Builds("builds", R.string.channel_builds, false),
    Organizations("organizations", R.string.channel_organizations, false),
    Reviews("reviews", R.string.channel_reviews, false),
    Security("security", R.string.channel_security, true),
    Stories("stories", R.string.channel_stories, false),
}

data class Notice(
    val channel: Channel,
    val title: String,
    val body: String,
    val destination: Destination,
    /** A second message about the same thing replaces the first, also a redelivered one. */
    val tag: String,
    val app: AppSlug? = null,
    val storyId: String? = null,
    /** The message that says it is over. */
    val over: Boolean = false,
) {
    /** About a person who wrote or about the owner's own account: not for a locked screen. */
    val personal get() = channel == Channel.Stories || channel == Channel.Security

    companion object {
        /**
         * The data of a push: `kind` (an alert kind of the contract, `security` or `new_story`), `title`,
         * `body`, `app`, `alertId` or `storyId`, and `closed` = `true` when it is over.
         */
        fun from(data: Map<String, String>): Notice? {
            val kind = data["kind"] ?: return null
            val title = data["title"]?.takeIf { it.isNotBlank() } ?: return null
            val app = AppSlug.entries.find { it.name == data["app"] }
            val alertId = data["alertId"]
            val storyId = data["storyId"]
            val page = app?.let(Destination::App) ?: Destination.Alerts
            val (channel, destination) = when (kind) {
                "server_down" -> Channel.Server to when {
                    app == null -> Destination.Alerts
                    data["closed"] == "true" -> Destination.App(app)
                    else -> Destination.ServerDown(app, alertId)
                }
                "errors_up" -> Channel.Errors to page
                "job_failed" -> Channel.Errors to Destination.Alerts
                "security" -> Channel.Security to Destination.Settings
                "quota" -> Channel.Quota to Destination.Alerts
                "build_failed" -> Channel.Builds to page
                "quiet_organizations" -> Channel.Organizations to page
                "low_review" -> Channel.Reviews to page
                "new_story" -> Channel.Stories to (storyId?.let { Destination.Story(it) } ?: Destination.Stories)
                else -> return null
            }
            val tag = storyId ?: alertId ?: "$kind:${app?.name.orEmpty()}"
            return Notice(channel, title, data["body"].orEmpty(), destination, tag, app, storyId.takeIf { kind == "new_story" }, data["closed"] == "true")
        }
    }
}
