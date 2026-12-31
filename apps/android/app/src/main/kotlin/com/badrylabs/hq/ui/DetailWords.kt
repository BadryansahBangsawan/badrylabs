package com.badrylabs.hq.ui

import androidx.annotation.PluralsRes
import androidx.annotation.StringRes
import androidx.compose.ui.graphics.vector.ImageVector
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppDetails
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OpsMetric
import com.badrylabs.hq.api.OpsSection
import com.badrylabs.hq.control.Filter

/**
 * What the numbers of an app are called and where they stand. The web dashboard has the same in
 * `apps/hq/src/lib/details.ts`; `DetailWordsTest` holds the two beside each other.
 */

/** How the page draws a group of numbers. [Rows] is also for a group it does not know. */
enum class Shape { Pick, Share, Percent, Versions, Rows }

private class GroupWords(@param:StringRes val title: Int, @param:StringRes val side: Int?, val shape: Shape)

/** The groups known today, per app because two apps use the same key. */
private fun groupsKnown(app: AppSlug): Map<String, GroupWords> = when (app) {
    AppSlug.catatkerja -> mapOf(
        "attendance" to GroupWords(R.string.group_attendance, R.string.thirty_days, Shape.Pick),
        "features" to GroupWords(R.string.group_features, R.string.thirty_days, Shape.Share),
    )
    AppSlug.catatsaldo -> mapOf(
        "family" to GroupWords(R.string.group_family, R.string.thirty_days, Shape.Pick),
        "retention" to GroupWords(R.string.group_retention, R.string.new_accounts_side, Shape.Percent),
        "features" to GroupWords(R.string.group_together, null, Shape.Rows),
        "devices" to GroupWords(R.string.group_devices, null, Shape.Versions),
    )
    else -> emptyMap()
}

/** What stands after a number, as in `14 usaha`. */
enum class UnitWord(@param:PluralsRes val words: Int) {
    Businesses(R.plurals.businesses_count),
    Groups(R.plurals.groups_count),
    People(R.plurals.people),
    Downloads(R.plurals.downloads_count),
}

class MetricWords(
    /** `null`: a number that is new since this version keeps the [own] words of its app. */
    @param:StringRes val label: Int?,
    /** Where a phone has no room for the label. */
    @param:StringRes val short: Int? = label,
    val icon: ImageVector? = null,
    val unit: UnitWord? = null,
    /** The list of businesses behind the number. */
    val filter: Filter? = null,
    /** Wrong as soon as it is not zero. */
    val danger: Boolean = false,
    /** What the label is about, as a version. */
    val own: String = "",
)

/** Every short name there is for a number, by the key of its group and its own, in the order of the drawings. */
private val METRICS: Map<String, MetricWords> by lazy {
    mapOf(
        "attendance.clock_in" to MetricWords(R.string.number_clock_in, icon = Icons.LogIn),
        "attendance.clock_out" to MetricWords(R.string.number_clock_out, icon = Icons.LogOut),
        "attendance.corrections" to MetricWords(R.string.number_corrections, icon = Icons.Pencil),
        "attendance.sent_late" to MetricWords(R.string.number_sent_late, icon = Icons.CloudUpload),
        "attendance.stopped_7d" to MetricWords(R.string.look_stopped, icon = Icons.UserX, filter = Filter.Stopped, danger = true),
        "health.setup_incomplete" to MetricWords(R.string.look_setup, icon = Icons.ListChecks, filter = Filter.Setup),
        "health.new_without_attendance" to MetricWords(R.string.look_unused, icon = Icons.Store, filter = Filter.Unused),
        "health.quiet_14d" to MetricWords(R.string.look_quiet, icon = Icons.Moon, filter = Filter.Quiet),
        "features.kasbon" to MetricWords(R.string.number_cash_advance, unit = UnitWord.Businesses),
        "features.jobs" to MetricWords(R.string.number_jobs, unit = UnitWord.Businesses),
        "features.payroll" to MetricWords(R.string.number_payroll, unit = UnitWord.Businesses),
        "features.transactions" to MetricWords(R.string.number_transactions, unit = UnitWord.Businesses),
        "features.mcp" to MetricWords(R.string.number_assistant, unit = UnitWord.Businesses),
        "family.groups" to MetricWords(R.string.number_groups, icon = Icons.Users, unit = UnitWord.Groups),
        "family.membersAverage" to MetricWords(R.string.number_members, R.string.number_members_short, Icons.User),
        "family.invitesCreated" to MetricWords(R.string.number_invites, R.string.number_invites_short, Icons.Send),
        "family.invitesAccepted" to MetricWords(R.string.number_joined, icon = Icons.UserCheck),
        "family.invitesExpired" to MetricWords(R.string.number_expired, icon = Icons.Clock),
        "features.sharedWalletPeople" to MetricWords(R.string.number_shared_wallet, icon = Icons.Wallet, unit = UnitWord.People),
        "features.sharedGoalPeople" to MetricWords(R.string.number_shared_goal, icon = Icons.Target, unit = UnitWord.People),
        "retention.day1" to MetricWords(R.string.number_day_1),
        "retention.day7" to MetricWords(R.string.number_day_7),
        "retention.day30" to MetricWords(R.string.number_day_30),
        "devices.signedIn" to MetricWords(R.string.number_signed_in),
    )
}

private const val VERSION = "appVersion_"
val OpsMetric.isVersion get() = key.length > VERSION.length && key.startsWith(VERSION)

fun wordsOf(section: String, metric: OpsMetric): MetricWords =
    if (metric.isVersion) {
        MetricWords(R.string.version_name, own = metric.key.removePrefix(VERSION).replace('_', '.'))
    } else {
        METRICS["$section.${metric.key}"] ?: MetricWords(null, own = metric.label)
    }

class Group(
    val key: String,
    /** `null`: a group that is new since this version keeps its [own] title. */
    @param:StringRes val title: Int?,
    val own: String,
    @param:StringRes val side: Int?,
    val shape: Shape,
    val metrics: List<OpsMetric>,
)

/** A number that needs a look, with the group it came from. */
data class Attention(val section: String, val metric: OpsMetric)

class Groups(val looks: List<Attention>, val groups: List<Group>)

/**
 * The groups of an app in the order of the drawings, the new ones last. What needs a look comes
 * from two of them, so it is a group of its own.
 */
fun groupsOf(app: AppSlug, sections: List<OpsSection>): Groups {
    val known = groupsKnown(app)
    fun needsLook(section: String, metric: OpsMetric) = section == "health" || (section == "attendance" && metric.key == "stopped_7d")
    val looks = sections.flatMap { (key, _, metrics) -> metrics.filter { needsLook(key, it) }.map { Attention(key, it) } }
    val groups = sections.mapNotNull { (key, title, metrics) ->
        val rest = metrics.filterNot { needsLook(key, it) }.ifEmpty { return@mapNotNull null }
        val words = known[key]
        Group(key, words?.title, title, words?.side, words?.shape ?: Shape.Rows, rest.sortedBy { placeOf("$key.${it.key}", METRICS.keys) })
    }
    // The number that is wrong comes last, as in the drawing.
    return Groups(looks.sortedBy { it.section != "health" }, groups.sortedBy { placeOf(it.key, known.keys) })
}

private fun placeOf(key: String, order: Set<String>) = order.indexOf(key).let { if (it < 0) order.size else it }

/** The six numbers of one business, as drawn. */
private val BUSINESS = listOf(
    "attendance.clock_in" to R.string.clocked_in_today,
    "attendance.corrections" to R.string.number_corrections,
    "features.kasbon" to R.string.number_cash_advance,
    "features.jobs" to R.string.number_jobs,
    "features.transactions" to R.string.number_transactions,
    "features.mcp" to R.string.number_assistant,
)

/** What the app sends about a business and the drawing leaves out. */
private val LEFT_OUT = setOf("attendance.clock_out", "attendance.sent_late", "attendance.days_since_attendance", "features.payroll")

/** The numbers of one business: the known ones by their short names, then what is new. */
fun businessNumbers(sections: List<OpsSection>): List<Pair<OpsMetric, MetricWords>> {
    val all = sections.flatMap { section -> section.metrics.map { "${section.key}.${it.key}" to it } }
    val names = BUSINESS.map { it.first }
    return BUSINESS.mapNotNull { (name, label) -> all.find { it.first == name }?.let { it.second to MetricWords(label) } } +
        all.filter { it.first !in names && it.first !in LEFT_OUT }.map { it.second to MetricWords(null, own = it.second.label) }
}

/** GitHub counts nothing for an app that was never released. */
val AppDetails.Repo.isReleased get() = versions.isNotEmpty() || downloadsTotal > 0

/** By the words of the label, the first that fits: `Mengubah ongkos pekerjaan` is about the price. */
private val EVENTS: List<Pair<Regex, ImageVector>> by lazy {
    listOf(
        "dicek" to Icons.Check,
        "lokasi" to Icons.MapPin,
        "ongkos" to Icons.Pencil,
        "kasbon" to Icons.HandCoins,
        "gaji|gajian|slip" to Icons.ReceiptText,
        "akun" to Icons.KeyRound,
        "(menambah|mengundang|mengaktifkan) karyawan" to Icons.UserPlus,
        "(menonaktifkan|menghapus) karyawan" to Icons.UserX,
        "peran|izin" to Icons.ShieldCheck,
        "asisten ai" to Icons.Bot,
        "pengaturan" to Icons.Settings2,
        "absen" to Icons.Clock,
        "pekerjaan" to Icons.Briefcase,
        "cabang" to Icons.MapPin,
        "karyawan" to Icons.User,
    ).map { (words, icon) -> Regex("\\b($words)\\b", RegexOption.IGNORE_CASE) to icon }
}

fun eventIcon(label: String): ImageVector = EVENTS.find { (words) -> words in label }?.second ?: Icons.History
