package com.badrylabs.hq

import com.badrylabs.hq.api.ActionRequest
import com.badrylabs.hq.api.Alert
import com.badrylabs.hq.api.Alerts
import com.badrylabs.hq.api.AndroidRelease
import com.badrylabs.hq.api.AndroidReleases
import com.badrylabs.hq.api.AppCheck
import com.badrylabs.hq.api.AppDetails
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.Contacts
import com.badrylabs.hq.api.DayValue
import com.badrylabs.hq.api.HistoryActor
import com.badrylabs.hq.api.HistoryItem
import com.badrylabs.hq.api.HistoryPage
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.Notifications
import com.badrylabs.hq.api.OpsAccount
import com.badrylabs.hq.api.OpsAccountsPage
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsActionResult
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsAudience
import com.badrylabs.hq.api.OpsEventsPage
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.OpsOrganizationsPage
import com.badrylabs.hq.api.Overview
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.api.OverviewDetail
import com.badrylabs.hq.api.OverviewEvent
import com.badrylabs.hq.api.Settings
import com.badrylabs.hq.api.SettingsInput
import com.badrylabs.hq.api.SignedInDevice
import com.badrylabs.hq.api.SignedInDevices
import com.badrylabs.hq.api.Site
import com.badrylabs.hq.api.SiteApp
import com.badrylabs.hq.api.SiteDraft
import com.badrylabs.hq.api.SiteSnapshot
import com.badrylabs.hq.api.StoriesPage
import com.badrylabs.hq.api.Story
import com.badrylabs.hq.api.StoryPatch
import com.badrylabs.hq.api.StoryState
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.client.request.HttpResponseData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.utils.io.ByteChannel
import io.ktor.utils.io.close
import io.ktor.utils.io.writeFully
import java.io.IOException
import java.security.MessageDigest
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** hq in memory, with the numbers of the drawings. Every name in it is invented. */
class FakeHq {
    val requests = mutableListOf<String>()

    /** Paths that are refused, with the status. */
    val refusals = mutableMapOf<String, Pair<Int, String>>()
    var offline = false

    /** While set, reads wait for it. */
    var gate: CompletableDeferred<Unit>? = null

    lateinit var overview: Overview
    lateinit var site: Site
    lateinit var settings: Settings
    lateinit var alerts: Alerts
    lateinit var history: List<HistoryItem>
    lateinit var stories: List<Story>
    lateinit var devices: List<SignedInDevice>
    lateinit var people: Map<OpsAppSlug, List<OpsAccount>>
    lateinit var businesses: List<OpsOrganization>
    lateinit var details: Map<AppSlug, AppDetails>

    /** What each business may have; without it nothing can be changed. */
    lateinit var limits: Map<String, OpsOrganizationDetail.Limits>
    lateinit var events: List<OpsEventsPage.Event>

    /** The key and the body of every action that arrived. */
    val actions = mutableListOf<Pair<String, String>>()

    /** What was carried out, by its key: once each, as the apps promise. */
    val carriedOut = mutableMapOf<String, OpsActionResult>()

    /** So many answers to actions get lost after the work was done. */
    var lost = 0

    /** The next version of the app, and its file. */
    lateinit var releases: AndroidReleases
    var file = ByteArray(0)

    /** While set, a file stops halfway until it completes. */
    var fileGate: CompletableDeferred<Unit>? = null

    /** While set, actions wait for it. */
    var actionGate: CompletableDeferred<Unit>? = null

    init {
        reset()
    }

    fun reset() {
        requests.clear()
        refusals.clear()
        offline = false
        gate = null
        actions.clear()
        carriedOut.clear()
        lost = 0
        actionGate = null
        overview = Sample.overview()
        site = Sample.site()
        settings = Sample.settings()
        alerts = Sample.alerts()
        history = Sample.history()
        stories = Sample.stories()
        devices = Sample.devices()
        people = Sample.people()
        businesses = Sample.businesses()
        details = SampleDetails.all()
        limits = businesses.associate { it.id to OpsOrganizationDetail.Limits(10, 5) }
        events = SampleDetails.events()
        releases = AndroidReleases(null, 1)
        fileGate = null
    }

    /** Offers a version with a file of its own; [notes] are said in both languages. */
    fun release(name: String, notes: List<String>, minimum: Long = 1) {
        file = ByteArray(400_000) { (it % 251).toByte() }
        val sum = MessageDigest.getInstance("SHA-256").digest(file).joinToString("") { "%02x".format(it) }
        releases = AndroidReleases(AndroidRelease(1_000, name, file.size.toLong(), sum, AndroidRelease.Notes(notes, notes), "2026-12-31T08:00:00Z"), minimum)
    }

    fun refuse(path: String, status: Int, code: String = "internal", field: String? = null, message: String = "Ditolak.") {
        val named = field?.let { ""","field":"$it"""" }.orEmpty()
        refusals[path] = status to """{"error":{"code":"$code","message":"$message"$named}}"""
    }

    val engine = MockEngine { request ->
        val path = request.url.encodedPath.removePrefix("/api/v1").removePrefix("/api/auth")
        val method = request.method.value
        val body = request.body.toByteArray().decodeToString()
        synchronized(requests) { requests += "$method $path $body".trim() }
        if (offline) throw IOException("offline")
        if (method == "GET") gate?.await()
        if (path.endsWith("/actions")) {
            synchronized(actions) { actions += request.headers["Idempotency-Key"]!! to body }
            actionGate?.await()
        }
        refusals["$method $path"]?.let { (status, text) -> return@MockEngine json(text, status) }
        val query = request.url.parameters
        when {
            path == "/sign-in/email" -> json("""{"twoFactorRedirect":true}""", header = "Set-Cookie" to "two_factor=abc")
            path.startsWith("/two-factor/") -> json("{}", header = "set-auth-token" to "token")
            path == "/api/android/release" -> answer(releases)
            path == "/api/android/release/1000" -> {
                val body = ByteChannel(autoFlush = true)
                CoroutineScope(Dispatchers.IO).launch {
                    body.writeFully(file.copyOf(file.size / 2))
                    fileGate?.await()
                    body.writeFully(file.copyOfRange(file.size / 2, file.size))
                    body.close(null)
                }
                respond(body)
            }
            path == "/overview" -> {
                val app = query["app"]?.let(AppSlug::valueOf)
                answer(if (app == null) overview else Sample.of(app, overview))
            }
            path == "/site" && method == "PUT" -> {
                site = site.copy(draft = read<SiteDraft>(body), hasChanges = true)
                answer(site)
            }
            path == "/site" -> answer(site)
            path == "/site/publish" || path == "/site/revert" -> {
                val next = site.published!!.copy(version = site.published!!.version + 1, publishedAt = Sample.ago(0), apps = site.draft.apps)
                site = site.copy(published = next, hasChanges = false)
                answer(next)
            }
            path == "/settings" && method == "PUT" -> {
                val input = read<SettingsInput>(body)
                settings = settings.copy(notifications = input.notifications, contacts = input.contacts)
                answer(settings)
            }
            path == "/settings" -> answer(settings)
            path == "/alerts" -> answer(alerts)
            path == "/history" -> {
                val rows = history.filter { (query["actor"] ?: it.actor.name) == it.actor.name && (query["app"] ?: it.app?.name) == it.app?.name && (query["action"] ?: it.action) == it.action }
                val page = query["page"]?.toInt() ?: 1
                val size = query["pageSize"]!!.toInt()
                answer(HistoryPage(rows.drop((page - 1) * size).take(size), page, size, rows.size.toLong(), rows.size.toLong(), alerts.open.size.toLong()))
            }
            path == "/stories" -> {
                val state = query["state"]
                val rows = stories.filter {
                    when (state) {
                        "new" -> it.state == StoryState.NEW
                        "archived" -> it.state == StoryState.archived
                        else -> it.state != StoryState.archived
                    }
                }
                val page = query["page"]?.toInt() ?: 1
                val size = query["pageSize"]!!.toInt()
                answer(StoriesPage(rows.drop((page - 1) * size).take(size), page, size, rows.size.toLong(), stories.count { it.state == StoryState.NEW }.toLong()))
            }
            path.startsWith("/stories/") -> {
                val story = stories.find { it.id == path.substringAfterLast('/') }
                    ?: return@MockEngine json("""{"error":{"code":"not_found","message":"Ceritanya nggak ketemu."}}""", 404)
                when (method) {
                    "DELETE" -> {
                        stories = stories - story
                        json("""{"ok":true}""")
                    }
                    "PATCH" -> {
                        val next = story.copy(state = read<StoryPatch>(body).state)
                        stories = stories.map { if (it.id == story.id) next else it }
                        answer(next)
                    }
                    else -> answer(story)
                }
            }
            path.startsWith("/apps/") && path.endsWith("/details") -> answer(details.getValue(AppSlug.valueOf(path.split('/')[2])))
            "/organizations/" in path -> {
                val row = businesses.find { it.id == path.split('/')[4] }
                    ?: return@MockEngine json("""{"error":{"code":"not_found","message":"Usaha ini tidak ada."}}""", 404)
                if (path.endsWith("/events")) {
                    val page = query["page"]!!.toInt()
                    val size = query["pageSize"]!!.toInt()
                    answer(OpsEventsPage(events.drop((page - 1) * size).take(size), page, size, events.size.toLong()))
                } else {
                    answer(SampleDetails.of(row, limits[row.id]))
                }
            }
            path.startsWith("/apps/") -> {
                val app = OpsAppSlug.valueOf(path.split('/')[2])
                val page = query["page"]?.toInt() ?: 1
                val size = query["pageSize"]?.toInt() ?: 20
                val q = query["q"].orEmpty()
                when (path.substringAfterLast('/')) {
                    "accounts" -> {
                        val all = people.getValue(app).filter { query["organizationId"] == null || it.organizationId == query["organizationId"] }
                            .filter { q in it.name || q in it.email.orEmpty() }
                        val by = mapOf(
                            "all" to all,
                            "active" to all.filter { it.lastSignInAt != null && it.status == OpsAccount.Status.active },
                            "never" to all.filter { it.lastSignInAt == null },
                            "disabled" to all.filter { it.status == OpsAccount.Status.disabled },
                        )
                        val rows = by.getValue(query["filter"] ?: "all")
                        fun n(key: String) = by.getValue(key).size.toLong()
                        answer(OpsAccountsPage(rows.drop((page - 1) * size).take(size), page, size, rows.size.toLong(), OpsAccountsPage.Counts(n("all"), n("active"), n("never"), n("disabled"))))
                    }
                    "organizations" -> {
                        val all = businesses.filter { q in it.name }
                        val by = mapOf(
                            "all" to all,
                            "active" to all.filter { it.activity.takeLast(7).sum() > 0 },
                            "quiet" to all.filter { it.activity.takeLast(14).sum() == 0L },
                            "frozen" to all.filter { it.status == OpsOrganization.Status.frozen },
                            "setup" to all.take(9),
                            "unused" to all.drop(9).take(6),
                            "stopped" to all.drop(15).take(2),
                        )
                        val rows = by.getValue(query["filter"] ?: "all")
                        fun n(key: String) = by.getValue(key).size.toLong()
                        answer(OpsOrganizationsPage(rows.drop((page - 1) * size).take(size), page, size, rows.size.toLong(), OpsOrganizationsPage.Counts(n("all"), n("active"), n("quiet"), n("frozen"))))
                    }
                    "audience" -> answer(OpsAudience(reached(query["audience"]!!, query["organizationId"])))
                    else -> {
                        val done = carriedOut.getOrPut(request.headers["Idempotency-Key"]!!) { carryOut(app, read<ActionRequest>(body).action) }
                        if (lost > 0) {
                            lost--
                            throw IOException("lost")
                        }
                        answer(done)
                    }
                }
            }
            path == "/sessions" && method == "GET" -> answer(SignedInDevices(devices))
            path.startsWith("/sessions/") -> {
                devices = devices.filter { it.id != path.substringAfterLast('/') }
                json("""{"ok":true}""")
            }
            path == "/security/authenticator" -> json("""{"totpUri":"otpauth://totp/hq:rina?secret=JBSWY3DPEHPK3PXP&issuer=hq"}""")
            path == "/security/authenticator/verify" || path == "/security/recovery-codes" ->
                json("""{"recoveryCodes":["aaaaa-11111","bbbbb-22222","ccccc-33333","ddddd-44444"]}""")
            else -> json("""{"ok":true}""")
        }
    }

    private fun reached(audience: String, business: String?) = people.getValue(OpsAppSlug.catatkerja)
        .count { (business == null || it.organizationId == business) && (audience == "all" || it.role.name == audience) }.toLong()

    private fun carryOut(app: OpsAppSlug, action: OpsAction): OpsActionResult {
        fun person(id: String, change: (OpsAccount) -> OpsAccount?) {
            people = people + (app to people.getValue(app).mapNotNull { if (it.id == id) change(it) else it })
        }
        fun business(id: String, change: (OpsOrganization) -> OpsOrganization?) {
            businesses = businesses.mapNotNull { if (it.id == id) change(it) else it }
        }
        var recipients: Long? = null
        when (action) {
            is OpsAction.FreezeOrganization -> business(action.organizationId) { it.copy(status = OpsOrganization.Status.frozen) }
            is OpsAction.ActivateOrganization -> business(action.organizationId) { it.copy(status = OpsOrganization.Status.active) }
            is OpsAction.DeleteOrganization -> business(action.organizationId) { null }
            is OpsAction.SetLimits -> limits = limits + (action.organizationId to OpsOrganizationDetail.Limits(action.employeeLimit, action.branchLimit))
            is OpsAction.SignOutAccount -> person(action.accountId) { it.copy(devices = 0) }
            is OpsAction.SendPasswordReset -> Unit
            is OpsAction.DisableAccount -> person(action.accountId) { it.copy(status = OpsAccount.Status.disabled, devices = 0) }
            is OpsAction.EnableAccount -> person(action.accountId) { it.copy(status = OpsAccount.Status.active) }
            is OpsAction.DeleteAccount -> person(action.accountId) { null }
            is OpsAction.SendAnnouncement -> {
                recipients = reached(action.audience.name, action.organizationId)
                history = listOf(Sample.sent("new", 0, action.title, recipients)) + history
            }
        }
        return OpsActionResult(ok = true, recipients = recipients)
    }

    private inline fun <reified T> read(body: String): T = HqJson.decodeFromString(body)

    private inline fun <reified T> MockRequestHandleScope.answer(value: T) = json(HqJson.encodeToString(value))

    private fun MockRequestHandleScope.json(body: String, status: Int = 200, header: Pair<String, String>? = null): HttpResponseData =
        respond(body, HttpStatusCode.fromValue(status), if (header == null) headersOf() else headersOf(header.first, header.second))
}

object Sample {
    private val today: LocalDate get() = LocalDate.now(ZoneId.of("Asia/Jakarta"))
    fun day(ago: Int): String = today.minusDays(ago.toLong()).toString()
    fun ago(minutes: Long): String = Instant.now().minus(minutes, ChronoUnit.MINUTES).truncatedTo(ChronoUnit.SECONDS).toString()

    private val HEIGHTS = listOf(17, 19, 20, 21, 20, 14, 6, 20, 22, 16, 23, 24, 15, 7, 22, 25, 26, 24, 25, 17, 8, 24, 27, 26, 28, 24, 14, 9, 29, 31)
    private fun line(values: List<Int>) = values.mapIndexed { i, value -> DayValue(day(values.size - 1 - i), value.toLong()) }

    private fun app(slug: AppSlug, name: String, status: OverviewApp.Status, active: Long? = null, version: String? = null, bars: List<Long?> = emptyList(), stars: Long? = null, response: Long? = null, crash: Double? = null, rating: Double? = null) =
        OverviewApp(slug, name, status, version, active, bars, crash, response, rating, stars, if (stars == null) null else 312, if (status == OverviewApp.Status.unreleased) null else ago(2), null)

    private fun event(id: String, app: AppSlug, kind: OverviewEvent.Kind, daysAgo: Int, label: String) =
        OverviewEvent(id, app, kind, ago(daysAgo * 1440L + 60), day(daysAgo), label)

    fun overview() = Overview(
        ago(1), 30, null, Overview.Headline(42, 5, 60), line(HEIGHTS),
        listOf(
            event("e1", AppSlug.catatkerja, OverviewEvent.Kind.down, 20, "Server mati"),
            event("e2", AppSlug.catatkerja, OverviewEvent.Kind.release, 13, "Rilis 0.3.0"),
            event("e3", AppSlug.catatkerja, OverviewEvent.Kind.review, 5, "Ulasan bintang 5"),
        ),
        listOf(
            app(AppSlug.catatkerja, "CatatKerja", OverviewApp.Status.up, 41, "0.3.0", HEIGHTS.map(Int::toLong), response = 212, crash = 0.004, rating = 4.6),
            app(AppSlug.catatsaldo, "CatatSaldo", OverviewApp.Status.up, 1, "0.1.0", List(30) { if (it > 18 && it % 3 != 0) 1L else 0L }, response = 148),
            app(AppSlug.pairdraw, "Pairdraw", OverviewApp.Status.up, null, "0.22.5", stars = 5),
            app(AppSlug.awet, "Awet", OverviewApp.Status.unreleased),
            app(AppSlug.catatberkas, "CatatBerkas", OverviewApp.Status.unreleased),
        ),
        null, 3, emptyList(),
    )

    fun of(slug: AppSlug, all: Overview): Overview {
        val row = all.apps.first { it.slug == slug }
        val people = row.activeThisWeek != null
        return all.copy(
            app = slug,
            headline = if (people) all.headline.copy(activeThisWeek = row.activeThisWeek) else Overview.Headline(null, null, null),
            line = if (people) all.line else emptyList(),
            events = all.events.filter { it.app == slug },
            detail = if (row.status == OverviewApp.Status.unreleased) null else OverviewDetail(
                60, 4, if (slug == AppSlug.catatkerja) 35 else null, 0.002, 86,
                listOf(OverviewDetail.Build("Rilis Android", true, ago(120), null), OverviewDetail.Build("API", false, ago(3000), null)),
                listOf(OverviewDetail.Crash("Kamera nggak kebuka", "14", "0.3.0", 2)),
                listOf(
                    OverviewDetail.Quota(OverviewDetail.Quota.Key.requests, 400_000, 10_000_000),
                    OverviewDetail.Quota(OverviewDetail.Quota.Key.photos, 8_400_000_000, 10_000_000_000),
                ),
                OverviewDetail.Reviews(4.6, 12, listOf(OverviewDetail.Review(5, "Absen jadi gampang banget.", day(5), "0.3.0"))),
            ),
        )
    }

    fun down(all: Overview) = all.copy(
        events = all.events + OverviewEvent("now", AppSlug.catatkerja, OverviewEvent.Kind.down, ago(4), day(0), "Server mati"),
        apps = all.apps.map { if (it.slug == AppSlug.catatkerja) it.copy(status = OverviewApp.Status.down, responseMs = null) else it },
    )

    fun firstDay(all: Overview) = all.copy(
        headline = Overview.Headline(0, null, 0), line = emptyList(), events = emptyList(), openAlerts = 0,
        apps = all.apps.map { it.copy(status = if (it.status == OverviewApp.Status.unreleased) it.status else OverviewApp.Status.unknown, activeThisWeek = null, bars = emptyList(), version = null, stars = null, checkedAt = null) },
    )

    private fun siteApp(slug: AppSlug, order: Int, status: SiteApp.Status, title: String, button: String, link: String? = null) =
        SiteApp(slug, order, status, SiteApp.Text(title, title), SiteApp.Text(button, button), link)

    fun site(): Site {
        val apps = listOf(
            siteApp(AppSlug.catatkerja, 0, SiteApp.Status.shown, "Absen, kasbon, gaji", "Unduh di Play Store", "https://contoh.id/kerja"),
            siteApp(AppSlug.catatsaldo, 1, SiteApp.Status.soon, "Satu bola, satu transaksi", "Segera di Play Store"),
            siteApp(AppSlug.catatberkas, 2, SiteApp.Status.building, "Berkas rapi", "Lagi dibangun"),
            siteApp(AppSlug.pairdraw, 3, SiteApp.Status.shown, "Gambar bareng", "Buka Pairdraw", "https://contoh.id/pairdraw"),
            siteApp(AppSlug.awet, 4, SiteApp.Status.soon, "Biar awet", "Segera"),
        )
        val visits = Site.Visits(
            318, 41, line(listOf(20, 22, 24, 28, 27, 22, 38, 33, 31, 28, 34, 33, 40, 38, 31, 29, 44, 46, 50, 41, 45, 43, 40, 36, 34, 39, 44, 48, 47, 52)),
            listOf(Site.Marker(day(22), "pairdraw"), Site.Marker(day(9), "instagram")),
            listOf(Site.Click(AppSlug.catatkerja, 96), Site.Click(AppSlug.catatsaldo, 58), Site.Click(AppSlug.catatberkas, 21), Site.Click(AppSlug.pairdraw, 74), Site.Click(AppSlug.awet, 39)),
        )
        return Site(SiteDraft(apps), SiteSnapshot(4, ago(5000), apps, contacts(), emptyList()), 3, false, visits, 3)
    }

    private fun contacts() = Contacts("badry.labs", "6281200000000")

    fun settings() = Settings(
        Notifications(serverDown = true, errorsUp = true, quota = true, lowReview = false, newStory = true, quietHours = null),
        contacts(), true,
        listOf(
            AppCheck(AppSlug.catatkerja, OverviewApp.Status.up, ago(2)),
            AppCheck(AppSlug.catatsaldo, OverviewApp.Status.up, ago(2)),
            AppCheck(AppSlug.pairdraw, OverviewApp.Status.up, ago(62)),
            AppCheck(AppSlug.awet, OverviewApp.Status.unreleased, null),
            AppCheck(AppSlug.catatberkas, OverviewApp.Status.unreleased, null),
        ),
        Settings.Security(true, 8, 2), 3,
    )

    private fun alert(id: String, kind: Alert.Kind, level: Alert.Level, app: AppSlug?, title: String, detail: String, closed: Boolean = false) =
        Alert(id, id, kind, level, app, title, detail, ago(if (closed) 30_000 else 60), if (closed) ago(29_990) else null)

    fun alerts() = Alerts(
        listOf(
            alert("a1", Alert.Kind.quota, Alert.Level.danger, AppSlug.catatkerja, "Tempat foto terisi 84%", "8,4 dari 10 GB"),
            alert("a2", Alert.Kind.build_failed, Alert.Level.danger, AppSlug.catatkerja, "Build API gagal", ""),
            alert("a3", Alert.Kind.quiet_organizations, Alert.Level.info, AppSlug.catatkerja, "3 usaha sepi 14 hari", ""),
        ),
        listOf(alert("a0", Alert.Kind.server_down, Alert.Level.info, AppSlug.catatkerja, "Server hidup lagi", "Mati 6 menit", closed = true)),
    )

    private fun history(id: Int, minutes: Long, actor: HistoryActor, action: String, app: AppSlug? = null, target: String? = null, label: String? = null) =
        HistoryItem("h$id", if (actor == HistoryActor.owner) HistoryItem.Source.audit else HistoryItem.Source.event, ago(minutes), actor, action, app, target, if (actor == HistoryActor.owner) HistoryItem.Result.ok else null, label)

    fun history() = (listOf(
        history(1, 30, HistoryActor.owner, "settings.save"),
        history(2, 90, HistoryActor.owner, "organization.freeze", AppSlug.catatkerja, "Toko Contoh"),
        history(5, 95, HistoryActor.owner, "account.disable", AppSlug.catatkerja, "Akun Contoh").copy(result = HistoryItem.Result.pending),
        sent("1", 14 * 1440L, "Versi 0.3.0 sudah bisa diunduh", 57),
        sent("2", 20 * 1440L, "Libur Natal: absen tetap jalan", 58),
        history(3, 1500, HistoryActor.system, "release", AppSlug.catatkerja, label = "Rilis 0.3.0"),
        history(4, 1700, HistoryActor.system, "build_failed", AppSlug.catatsaldo, label = "Build API gagal"),
    ) + List(24) { history(10 + it, 4000L + it * 700, HistoryActor.system, "up", AppSlug.catatkerja, label = "Server hidup lagi") }).sortedByDescending { it.at }

    fun sent(id: String, minutes: Long, title: String, recipients: Long?, result: HistoryItem.Result = HistoryItem.Result.ok) =
        history(0, minutes, HistoryActor.owner, "announcement.send", AppSlug.catatkerja).copy(id = "s$id", result = result, announcement = HistoryItem.Announcement(title, recipients))

    private val BUSINESSES = listOf(
        Triple("Toko Sinar Pagi", 6L, 0), Triple("Bengkel Maju Terus", 12L, 0), Triple("CV Karya Bersama Nusantara Timur", 24L, 1),
        Triple("Kedai Senja", 5L, 2), Triple("Warung Bu Ina", 2L, 18), Triple("Studio Foto Lensa", 3L, 3),
    )

    fun businesses() = List(35) { i ->
        val (name, employees, days) = BUSINESSES.getOrNull(i) ?: Triple("Usaha Contoh ${i + 1}", 1L + i % 4, if (i < 18) 1 else 9)
        val activity = List(30) { day -> if (29 - day < days || (day * 7 + i) % 5 == 0) 0L else ((day * 13 + i * 5) % 9).toLong() }
        OpsOrganization("o${i + 1}", name, "Rina Lestari", employees, 1L + i % 2, if (i == 34) OpsOrganization.Status.frozen else OpsOrganization.Status.active, "2026-08-12T03:00:00Z", ago(days * 1440L + 5), activity)
    }

    private fun person(id: String, name: String, role: OpsAccount.Role, business: Int?, email: String? = null) = OpsAccount(
        id, name, email ?: "${name.substringBefore(' ').lowercase()}@contoh.id", role,
        business?.let { "o${it + 1}" }, business?.let { BUSINESSES[it].first }, OpsAccount.Status.active, "2026-08-12T03:00:00Z", ago(30), 2,
    )

    fun people(): Map<OpsAppSlug, List<OpsAccount>> {
        val named = listOf(
            person("u1", "Rina Lestari", OpsAccount.Role.owner, 0),
            person("u2", "Andi Wijaya", OpsAccount.Role.employee, 0),
            person("u3", "Yohanes Rumbiak", OpsAccount.Role.admin, 1),
            person("u4", "Siti Nurhaliza Rahmawati Putri", OpsAccount.Role.employee, 2),
            person("u5", "Dewi Anggraini", OpsAccount.Role.owner, 3),
            person("u6", "Bagas Tanpa Usaha", OpsAccount.Role.employee, null),
            person("u7", "Lama Pergi", OpsAccount.Role.employee, 1).copy(status = OpsAccount.Status.disabled, devices = 0),
        )
        val others = List(52) { person("u${it + 8}", "Orang Contoh ${it + 8}", OpsAccount.Role.employee, 2 + it % 4).copy(lastSignInAt = if (it % 3 == 0) null else ago(it * 700L)) }
        val alone = listOf("Maya Kusuma", "Tono Saputra").mapIndexed { i, name -> person("s${i + 1}", name, OpsAccount.Role.user, null) }
        return mapOf(OpsAppSlug.catatkerja to named + others, OpsAppSlug.catatsaldo to alone)
    }

    fun stories() = listOf(
        Story("s1", "Butuh stok yang nyambung antar cabang.", "Toko bangunan, 3 cabang", "6281200000001", StoryState.NEW, ago(200)),
        Story("s2", "Mau booking online sama pengingat WA.", "Klinik gigi", "klinik@contoh.id", StoryState.read, ago(1500)),
        Story("s3", "Website sama menu QR.", "Kafe", "kafe@contoh.id", StoryState.answered, ago(4500)),
    )

    fun devices() = listOf(
        SignedInDevice("d1", true, "badrylabs-hq/1.0.0 (Android 16; Pixel 7)", ago(9000), ago(1), ago(-9000)),
        SignedInDevice("d2", false, "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0 Safari/537.36", ago(9000), ago(300), ago(-9000)),
    )
}
