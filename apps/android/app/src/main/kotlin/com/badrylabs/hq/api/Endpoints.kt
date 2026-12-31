package com.badrylabs.hq.api

import kotlinx.serialization.KSerializer
import kotlinx.serialization.serializer

/** One operation of the contract: what `ContractTest` compares and what `HqApi` sends. */
class Endpoint<R>(
    /** `operationId` in `openapi.json`. */
    val id: String,
    val method: String,
    val path: String,
    val response: KSerializer<R>,
    val body: KSerializer<*>? = null,
    val query: List<String> = emptyList(),
)

private inline fun <reified R> endpoint(
    id: String,
    method: String,
    path: String,
    body: KSerializer<*>? = null,
    query: List<String> = emptyList(),
) = Endpoint(id, method, path, serializer<R>(), body, query)

/** Every operation the app uses: those of a signed-in owner, its next version and its crashes. */
object Endpoints {
    private const val V1 = "/api/v1"
    private val paged = listOf("page", "pageSize")

    val getOverview = endpoint<Overview>("getOverview", "GET", "$V1/overview", query = listOf("days", "app"))
    val listStories = endpoint<StoriesPage>("listStories", "GET", "$V1/stories", query = listOf("state") + paged)
    val getStory = endpoint<Story>("getStory", "GET", "$V1/stories/{id}")
    val updateStory = endpoint<Story>("updateStory", "PATCH", "$V1/stories/{id}", serializer<StoryPatch>())
    val deleteStory = endpoint<Ok>("deleteStory", "DELETE", "$V1/stories/{id}")
    val getSite = endpoint<Site>("getSite", "GET", "$V1/site")
    val saveSite = endpoint<Site>("saveSite", "PUT", "$V1/site", serializer<SiteDraft>())
    val publishSite = endpoint<SiteSnapshot>("publishSite", "POST", "$V1/site/publish")
    val revertSite = endpoint<SiteSnapshot>("revertSite", "POST", "$V1/site/revert")
    val getAlerts = endpoint<Alerts>("getAlerts", "GET", "$V1/alerts")
    val getHistory = endpoint<HistoryPage>("getHistory", "GET", "$V1/history", query = listOf("app", "actor", "action") + paged)
    val getSettings = endpoint<Settings>("getSettings", "GET", "$V1/settings")
    val saveSettings = endpoint<Settings>("saveSettings", "PUT", "$V1/settings", serializer<SettingsInput>())
    val addDevice = endpoint<Ok>("addDevice", "POST", "$V1/devices", serializer<DeviceRegistration>())
    val removeDevice = endpoint<Ok>("removeDevice", "DELETE", "$V1/devices", serializer<DeviceRemoval>())
    val listSessions = endpoint<SignedInDevices>("listSessions", "GET", "$V1/sessions")
    val signOutSession = endpoint<Ok>("signOutSession", "DELETE", "$V1/sessions/{id}")
    val signOutAll = endpoint<Ok>("signOutAll", "DELETE", "$V1/sessions")
    val getSecurity = endpoint<SecurityStatus>("getSecurity", "GET", "$V1/security")
    val changePassword = endpoint<Ok>("changePassword", "POST", "$V1/security/password", serializer<PasswordChange>())
    val startAuthenticator =
        endpoint<AuthenticatorSetup>("startAuthenticator", "POST", "$V1/security/authenticator", serializer<AuthenticatorStart>())
    val confirmAuthenticator = endpoint<RecoveryCodes>(
        "confirmAuthenticator", "POST", "$V1/security/authenticator/verify", serializer<AuthenticatorCheck>(),
    )
    val createRecoveryCodes =
        endpoint<RecoveryCodes>("createRecoveryCodes", "POST", "$V1/security/recovery-codes", serializer<PasswordCheck>())
    val listAccounts = endpoint<OpsAccountsPage>(
        "listAccounts",
        "GET",
        "$V1/apps/{slug}/accounts",
        query = listOf("q", "filter", "organizationId") + paged,
    )
    val listOrganizations = endpoint<OpsOrganizationsPage>(
        "listOrganizations",
        "GET",
        "$V1/apps/{slug}/organizations",
        query = listOf("q", "filter") + paged,
    )
    val getOrganization = endpoint<OpsOrganizationDetail>("getOrganization", "GET", "$V1/apps/{slug}/organizations/{id}")
    val listOrganizationEvents = endpoint<OpsEventsPage>(
        "listOrganizationEvents",
        "GET",
        "$V1/apps/{slug}/organizations/{id}/events",
        query = paged,
    )
    val getAppDetails = endpoint<AppDetails>("getAppDetails", "GET", "$V1/apps/{slug}/details")
    val getAudience = endpoint<OpsAudience>(
        "getAudience",
        "GET",
        "$V1/apps/{slug}/audience",
        query = listOf("audience", "organizationId"),
    )
    val runAction = endpoint<OpsActionResult>("runAction", "POST", "$V1/apps/{slug}/actions", serializer<ActionRequest>())

    /** Public, so an app that is too old or signed out still gets its next version. */
    val getAndroidRelease = endpoint<AndroidReleases>("getAndroidRelease", "GET", "/api/android/release")

    val reportAndroidCrash = endpoint<Unit>("reportAndroidCrash", "POST", "/api/errors/android", serializer<AndroidCrash>())

    /** The file itself is no JSON, so it has no [Endpoint]. */
    const val ANDROID_PACKAGE = "/api/android/release/{versionCode}"

    val all: List<Endpoint<*>> = listOf(
        getOverview, listStories, getStory, updateStory, deleteStory, getSite, saveSite, publishSite,
        revertSite, getAlerts, getHistory, getSettings, saveSettings, addDevice, removeDevice,
        listSessions, signOutSession, signOutAll, getSecurity, changePassword, startAuthenticator,
        confirmAuthenticator, createRecoveryCodes, listAccounts, listOrganizations, getOrganization,
        listOrganizationEvents, getAppDetails, getAudience, runAction, getAndroidRelease, reportAndroidCrash,
    )
}
