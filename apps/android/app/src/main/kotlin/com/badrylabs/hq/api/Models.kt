/**
 * The bodies of `packages/contract/openapi.json` that this app sends or reads. `ContractTest` fails
 * when a name, type, null or required mark here differs from the file. Times are ISO 8601 text.
 */
@file:OptIn(ExperimentalSerializationApi::class)

package com.badrylabs.hq.api

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonClassDiscriminator

@Serializable
enum class AppSlug { catatkerja, catatsaldo, catatberkas, pairdraw, awet }

@Serializable
enum class OpsAppSlug { catatkerja, catatsaldo }

@Serializable
enum class ErrorCode {
    invalid_request,
    unauthorized,
    forbidden,
    totp_required,
    bot_check_failed,
    not_found,
    conflict,
    upgrade_required,
    rate_limited,
    app_unavailable,
    internal,
}

@Serializable
data class ApiError(val error: Detail) {
    @Serializable
    data class Detail(val code: ErrorCode, val message: String, val field: String? = null)
}

@Serializable
data class Ok(val ok: Boolean)

@Serializable
data class DayValue(val date: String, val value: Long)

@Serializable
data class Overview(
    val generatedAt: String,
    val days: Int,
    val app: AppSlug?,
    val headline: Headline,
    val line: List<DayValue>,
    val events: List<OverviewEvent>,
    val apps: List<OverviewApp>,
    val detail: OverviewDetail?,
    val openAlerts: Long,
    val sourcesOff: List<Source>,
) {
    /** Where numbers come from that need a key the server does not have. */
    @Serializable
    enum class Source { cloudflare, github, play }

    @Serializable
    data class Headline(
        val activeThisWeek: Long?,
        val deltaFromLastWeek: Long?,
        val accountsTotal: Long?,
    )
}

@Serializable
data class OverviewEvent(
    val id: String,
    val app: AppSlug?,
    val kind: Kind,
    val at: String,
    val date: String,
    val label: String,
) {
    @Serializable
    enum class Kind { release, down, up, build_failed, review }
}

@Serializable
data class OverviewApp(
    val slug: AppSlug,
    val name: String,
    val status: Status,
    val version: String?,
    val activeThisWeek: Long?,
    val bars: List<Long?>,
    val crashRate: Double?,
    val responseMs: Long?,
    val rating: Double?,
    val stars: Long?,
    val downloads: Long?,
    val checkedAt: String?,
    val alertedAt: String?,
    val crashDate: String? = null,
    val ratingDate: String? = null,
) {
    @Serializable
    enum class Status { up, down, unknown, unreleased }
}

@Serializable
data class OverviewDetail(
    val accountsTotal: Long?,
    val newAccounts: Long?,
    val organizationsTotal: Long?,
    val serverErrorRate: Double?,
    val installs: Long?,
    val builds: List<Build>,
    val topCrashes: List<Crash>,
    val quotas: List<Quota>,
    val reviews: Reviews?,
    /** `null`: hq does not say, so nobody knows. */
    val inPlay: Boolean? = null,
    val installsDate: String? = null,
    val anrRate: Double? = null,
    val anrDate: String? = null,
) {
    @Serializable
    data class Build(val name: String, val ok: Boolean, val at: String, val url: String?)

    @Serializable
    data class Crash(
        val title: String,
        val androidVersion: String,
        val appVersion: String,
        val people: Long,
    )

    @Serializable
    data class Quota(val key: Key, val used: Long, val limit: Long) {
        @Serializable
        enum class Key { requests, photos, database }
    }

    @Serializable
    data class Reviews(val average: Double, val count: Long, val items: List<Review>)

    @Serializable
    data class Review(val stars: Int, val text: String, val date: String, val version: String)
}

@Serializable
enum class StoryState {
    @SerialName("new") NEW,
    read,
    answered,
    archived,
}

@Serializable
data class Story(
    val id: String,
    val text: String,
    val name: String,
    val contact: String,
    val state: StoryState,
    val createdAt: String,
)

@Serializable
data class StoriesPage(
    val items: List<Story>,
    val page: Int,
    val pageSize: Int,
    val total: Long,
    val newCount: Long,
)

@Serializable
data class StoryPatch(val state: StoryState)

@Serializable
data class SiteApp(
    val slug: AppSlug,
    val order: Int,
    val status: Status,
    val title: Text,
    val button: Text,
    val link: String?,
) {
    @Serializable
    enum class Status { shown, soon, building, hidden }

    @Serializable
    data class Text(val id: String, val en: String)
}

@Serializable
data class Contacts(val instagram: String, val whatsapp: String)

@Serializable
data class SiteSnapshot(
    val version: Int,
    val publishedAt: String,
    val apps: List<SiteApp>,
    val contacts: Contacts,
    val changes: List<DayValue>,
)

@Serializable
data class SiteDraft(val apps: List<SiteApp>)

@Serializable
data class Site(
    val draft: SiteDraft,
    val published: SiteSnapshot?,
    val previousVersion: Int?,
    val hasChanges: Boolean,
    val visits: Visits,
    /** Newer than some servers; see [Settings.apps]. */
    val openAlerts: Long? = null,
) {
    @Serializable
    data class Visits(
        val thisWeek: Long,
        val deltaFromLastWeek: Long,
        val line: List<DayValue>,
        val markers: List<Marker>,
        val clicks: List<Click>,
    )

    /** `source` is an app slug or `instagram`. */
    @Serializable
    data class Marker(val date: String, val source: String)

    @Serializable
    data class Click(val app: AppSlug, val count: Long)
}

@Serializable
data class Alert(
    val id: String,
    val key: String,
    val kind: Kind,
    val level: Level,
    val app: AppSlug?,
    val title: String,
    val detail: String,
    val openedAt: String,
    val closedAt: String?,
) {
    @Serializable
    enum class Kind { server_down, errors_up, quota, build_failed, job_failed, quiet_organizations, low_review }

    @Serializable
    enum class Level { danger, info }
}

@Serializable
data class Alerts(val open: List<Alert>, val closed: List<Alert>)

@Serializable
data class Notifications(
    val serverDown: Boolean,
    val errorsUp: Boolean,
    val quota: Boolean,
    val lowReview: Boolean,
    val newStory: Boolean,
    val quietHours: QuietHours?,
) {
    /** `HH:MM` in WIB. */
    @Serializable
    data class QuietHours(val from: String, val to: String)
}

@Serializable
data class SettingsInput(val notifications: Notifications, val contacts: Contacts)

@Serializable
data class Settings(
    val notifications: Notifications,
    val contacts: Contacts,
    val telegramConnected: Boolean,
    /** This and the two below came to the contract later: `null` means the server is older. */
    val apps: List<AppCheck>? = null,
    val security: Security? = null,
    val openAlerts: Long? = null,
) {
    @Serializable
    data class Security(val totpEnabled: Boolean, val recoveryCodesLeft: Long, val devices: Long)
}

@Serializable
data class AppCheck(val slug: AppSlug, val status: OverviewApp.Status, val checkedAt: String?)

@Serializable
data class SecurityStatus(val totpEnabled: Boolean, val recoveryCodesLeft: Long)

@Serializable
data class PasswordChange(val currentPassword: String, val newPassword: String, val totp: String)

@Serializable
data class PasswordCheck(val password: String, val totp: String)

/** One of [totp] and [recoveryCode]. */
@Serializable
data class AuthenticatorStart(
    val password: String,
    val totp: String? = null,
    val recoveryCode: String? = null,
)

@Serializable
data class AuthenticatorSetup(val totpUri: String)

@Serializable
data class AuthenticatorCheck(val totp: String)

@Serializable
data class RecoveryCodes(val recoveryCodes: List<String>)

@Serializable
data class DeviceRegistration(
    val fcmToken: String,
    val name: String? = null,
    val appVersion: String,
)

@Serializable
data class DeviceRemoval(val fcmToken: String)

@Serializable
data class SignedInDevice(
    val id: String,
    val current: Boolean,
    val userAgent: String?,
    val signedInAt: String,
    val lastSeenAt: String,
    val expiresAt: String,
)

@Serializable
data class SignedInDevices(val items: List<SignedInDevice>)

@Serializable
data class Heartbeat(val lastRunAt: String?, val ageSeconds: Long?)

/** The newest version of this app, and the oldest `versionCode` that hq still serves. */
/** Why the app stopped by itself. Every text is a name in the code, see `CrashReports`. */
@Serializable
data class AndroidCrash(val kinds: List<String>, val place: String, val line: Long, val versionName: String, val android: Long)

@Serializable
data class AndroidReleases(val newest: AndroidRelease?, val minimum: Long)

@Serializable
data class AndroidRelease(
    val versionCode: Long,
    val versionName: String,
    /** Bytes of the file. */
    val size: Long,
    /** SHA-256 of the file, in hex. */
    val sha256: String,
    val notes: Notes,
    val publishedAt: String,
) {
    /** What changed, one to three lines in each language. */
    @Serializable
    data class Notes(val id: List<String>, val en: List<String>)
}

@Serializable
enum class HistoryActor { owner, system }

@Serializable
data class HistoryItem(
    val id: String,
    val source: Source,
    val at: String,
    val actor: HistoryActor,
    val action: String,
    val app: AppSlug?,
    val target: String?,
    val result: Result?,
    val label: String?,
    /** Only on `announcement.send`. */
    val announcement: Announcement? = null,
) {
    /** [recipients] is `null` until the app has said how many. */
    @Serializable
    data class Announcement(val title: String, val recipients: Long?)

    @Serializable
    enum class Source { audit, event }

    @Serializable
    enum class Result { pending, ok, failed }
}

@Serializable
data class HistoryPage(
    val items: List<HistoryItem>,
    val page: Int,
    val pageSize: Int,
    val total: Long,
    /** This and [openAlerts] are newer than some servers; see [Settings.apps]. */
    val thisMonth: Long? = null,
    val openAlerts: Long? = null,
)

/** A person or a business of an app. */
sealed interface OpsRow {
    val id: String
    val name: String
}

@Serializable
data class OpsAccount(
    override val id: String,
    override val name: String,
    val email: String?,
    val role: Role,
    val organizationId: String?,
    val organizationName: String?,
    val status: Status,
    val createdAt: String,
    val lastSignInAt: String?,
    val devices: Long,
) : OpsRow {
    @Serializable
    enum class Role { owner, admin, employee, user }

    @Serializable
    enum class Status { active, disabled }
}

@Serializable
data class OpsAccountsPage(
    val items: List<OpsAccount>,
    val page: Int,
    val pageSize: Int,
    val total: Long,
    val counts: Counts,
) {
    @Serializable
    data class Counts(val all: Long, val active: Long, val never: Long, val disabled: Long)
}

@Serializable
data class OpsOrganization(
    override val id: String,
    override val name: String,
    val ownerName: String,
    val employees: Long,
    val branches: Long,
    val status: Status,
    val createdAt: String,
    val lastActiveAt: String?,
    val activity: List<Long>,
) : OpsRow {
    @Serializable
    enum class Status { active, frozen }
}

@Serializable
data class OpsOrganizationsPage(
    val items: List<OpsOrganization>,
    val page: Int,
    val pageSize: Int,
    val total: Long,
    val counts: Counts,
) {
    @Serializable
    data class Counts(val all: Long, val active: Long, val quiet: Long, val frozen: Long)
}

/** One number of an app's details; `null` is a number it does not have, never zero. */
@Serializable
data class OpsMetric(
    val key: String,
    val label: String,
    val value: Double?,
    val unit: Unit,
    /** The last 30 WIB days, oldest first. */
    val series: List<Day>? = null,
) {
    @Serializable
    enum class Unit { count, percent, bytes, days }

    @Serializable
    data class Day(val date: String, val value: Double?)
}

@Serializable
data class OpsSection(val key: String, val title: String, val metrics: List<OpsMetric>)

@Serializable
data class OpsOrganizationDetail(
    val id: String,
    val name: String,
    val ownerName: String,
    val employees: Long,
    val branches: Long,
    val status: OpsOrganization.Status,
    val createdAt: String,
    val lastActiveAt: String?,
    val activity: List<Long>,
    /** The most active employees and branches it may have. */
    val limits: Limits? = null,
    val sections: List<OpsSection>,
    val setup: List<Step>,
    val storageBytes: Long?,
    val notes: List<Note>,
) {
    @Serializable
    data class Limits(val employees: Long, val branches: Long)

    @Serializable
    data class Step(val key: String, val label: String, val done: Boolean)

    @Serializable
    data class Note(val id: String, val text: String, val createdAt: String)
}

/** What happened in a business, newest first. */
@Serializable
data class OpsEventsPage(val items: List<Event>, val page: Int, val pageSize: Int, val total: Long) {
    @Serializable
    data class Event(val id: String, val at: String, val actorName: String, val label: String)
}

/** The parts of the page of an app that take a second read. */
@Serializable
data class AppDetails(
    val slug: AppSlug,
    val generatedAt: String,
    val sections: List<OpsSection>?,
    /** The app has a server that gave no answer now. */
    val silent: Boolean,
    val repo: Repo?,
    val site: SiteVisits,
) {
    @Serializable
    data class SiteVisits(val opened: Long, val pressed: Long, val pressedRepo: Long)

    @Serializable
    data class Counted(val name: String, val count: Long)

    @Serializable
    data class Repo(
        val url: String,
        val readAt: String,
        val downloadsThisWeek: Long?,
        val downloadsDelta: Long?,
        val downloadsPerDay: List<Day>,
        val downloadsTotal: Long,
        val stars: Long,
        val versions: List<Version>,
        val files: List<Counted>,
        val views: Long?,
        val clones: Long?,
        val referrers: List<Counted>,
        val issues: Issues,
    ) {
        @Serializable
        data class Day(val date: String, val value: Long?)

        @Serializable
        data class Version(val version: String, val downloads: Long)

        @Serializable
        data class Issues(val open: Long, val unanswered: Long, val pulls: Long)
    }
}

/** The number of people an announcement would reach now. */
@Serializable
data class OpsAudience(val recipients: Long)

@Serializable
@JsonClassDiscriminator("action")
sealed interface OpsAction {
    @Serializable
    @SerialName("organization.freeze")
    data class FreezeOrganization(val organizationId: String) : OpsAction

    @Serializable
    @SerialName("organization.activate")
    data class ActivateOrganization(val organizationId: String) : OpsAction

    @Serializable
    @SerialName("organization.delete")
    data class DeleteOrganization(val organizationId: String) : OpsAction

    @Serializable
    @SerialName("organization.setLimits")
    data class SetLimits(
        val organizationId: String,
        val employeeLimit: Long,
        val branchLimit: Long,
    ) : OpsAction

    @Serializable
    @SerialName("account.signOut")
    data class SignOutAccount(val accountId: String) : OpsAction

    @Serializable
    @SerialName("account.sendPasswordReset")
    data class SendPasswordReset(val accountId: String) : OpsAction

    @Serializable
    @SerialName("account.disable")
    data class DisableAccount(val accountId: String) : OpsAction

    @Serializable
    @SerialName("account.enable")
    data class EnableAccount(val accountId: String) : OpsAction

    @Serializable
    @SerialName("account.delete")
    data class DeleteAccount(val accountId: String) : OpsAction

    @Serializable
    @SerialName("announcement.send")
    data class SendAnnouncement(
        val title: String,
        val body: String,
        val audience: Audience,
        /** Only the people of this business. Without it everybody of the audience. */
        val organizationId: String? = null,
    ) : OpsAction

    @Serializable
    enum class Audience { all, owner, admin }
}

@Serializable
data class ActionRequest(val action: OpsAction, val totp: String, val confirmName: String? = null)

@Serializable
data class OpsActionResult(val ok: Boolean, val recipients: Long?)
