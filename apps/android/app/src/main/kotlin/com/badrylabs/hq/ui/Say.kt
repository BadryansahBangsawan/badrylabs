package com.badrylabs.hq.ui

import android.app.Application
import android.app.LocaleManager
import android.content.Context
import android.content.res.Configuration
import android.content.res.Resources
import android.os.Build
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import com.badrylabs.hq.R
import com.badrylabs.hq.api.OpsMetric
import java.math.RoundingMode
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

/** Every number of hq is counted in this day. */
val WIB: ZoneId = ZoneId.of("Asia/Jakarta")

fun millis(at: String): Long = Instant.parse(at).toEpochMilli()

fun dayOf(at: Long, zone: ZoneId = WIB): LocalDate = Instant.ofEpochMilli(at).atZone(zone).toLocalDate()

/** How long something has been going on, in the largest unit that says enough. */
data class Span(val value: Long, val unit: Unit) {
    enum class Unit { Minutes, Hours, Days }

    companion object {
        fun of(ms: Long): Span {
            val minutes = (ms / 60_000).coerceAtLeast(0)
            return when {
                minutes < 60 -> Span(minutes, Unit.Minutes)
                minutes < 48 * 60 -> Span(minutes / 60, Unit.Hours)
                else -> Span(minutes / (24 * 60), Unit.Days)
            }
        }
    }
}

/** Numbers, days and times in the words of the phone's language: English, or Indonesian for all others. */
class Say(private val words: Resources, private val zone: ZoneId = ZoneId.systemDefault()) {
    private val english = words.configuration.locales[0].language == "en"
    private val locale: Locale = if (english) Locale.ENGLISH else Locale.forLanguageTag("id-ID")
    private val whole = NumberFormat.getIntegerInstance(locale)
    private val one = NumberFormat.getNumberInstance(locale).apply {
        maximumFractionDigits = 1
        roundingMode = RoundingMode.HALF_UP
    }
    private val percent = NumberFormat.getPercentInstance(locale).apply {
        maximumFractionDigits = 2
        roundingMode = RoundingMode.HALF_UP
    }
    private val shortDay = DateTimeFormatter.ofPattern("d MMM", locale)
    private val longDay = DateTimeFormatter.ofPattern("d MMMM", locale)
    private val longDayYear = DateTimeFormatter.ofPattern("d MMMM yyyy", locale)
    private val time = DateTimeFormatter.ofPattern(if (english) "HH:mm" else "HH.mm", locale)

    fun count(value: Long): String = whole.format(value)
    fun decimal(value: Double): String = one.format(value)
    fun percent(ratio: Double): String = percent.format(ratio)

    /** For places without room for every digit: 12.480 stays, 128.450 becomes 128 rb. */
    fun short(value: Long): String = when {
        value < 100_000 -> whole.format(value)
        value < 1_000_000 -> words.getString(R.string.thousands, whole.format(value / 1000))
        value < 1_000_000_000 -> words.getString(R.string.millions, one.format(value / 1e6))
        else -> words.getString(R.string.billions, one.format(value / 1e9))
    }

    /** A quota speaks one unit on both sides: 0,4 jt dari 10 jt. */
    fun requests(value: Long): String =
        if (value < 100_000) whole.format(value) else words.getString(R.string.millions, one.format(value / 1e6))

    fun bytes(value: Long): String {
        val (unit, size) = listOf("TB" to 1e12, "GB" to 1e9, "MB" to 1e6, "KB" to 1e3).find { value >= it.second }
            ?: return "$value B"
        return "${one.format(value / size)} $unit"
    }

    /** A number of an app. One it does not have is a dash, never a zero. */
    fun metric(value: Double?, unit: OpsMetric.Unit): String {
        if (value == null) return "–"
        val number = if (value % 1 == 0.0) short(value.toLong()) else decimal(value)
        return when (unit) {
            OpsMetric.Unit.percent -> percent(value / 100)
            OpsMetric.Unit.bytes -> bytes(value.toLong())
            OpsMetric.Unit.days -> "$number ${words.getQuantityString(R.plurals.days, plural(value))}"
            OpsMetric.Unit.count -> number
        }
    }

    /** `14 usaha`. */
    fun metric(value: Double?, unit: OpsMetric.Unit, word: UnitWord?): String = metric(value, unit).let {
        if (word == null || value == null) it else words.getQuantityString(word.words, plural(value), it)
    }

    /** `3 orang`, with every digit. */
    fun counted(value: Long, unit: UnitWord): String = words.getQuantityString(unit.words, plural(value.toDouble()), count(value))

    private fun plural(value: Double) = if (value == 1.0) 1 else 2

    fun name(of: MetricWords): String = of.label?.let { words.getString(it, of.own) } ?: of.own
    fun shortName(of: MetricWords): String = of.short?.let { words.getString(it, of.own) } ?: of.own

    /** `2026-12-09` becomes `9 Des`. */
    fun day(date: String): String = day(LocalDate.parse(date))
    fun day(date: LocalDate): String = shortDay.format(date)

    /** The time on the clock of this phone. */
    fun clock(at: Long): String = time.format(Instant.ofEpochMilli(at).atZone(zone))

    /** The time of something that is usually of today, with its day once it is not. */
    fun since(at: Long, now: Long): String = if (day(at) == day(now)) clock(at) else "${day(day(at))} ${clock(at)}"

    /** `22:00` of the settings, the way this language writes it. */
    fun hour(clock: String): String = if (english) clock else clock.replace(':', '.')

    fun ago(at: String, now: Long): String {
        val then = millis(at)
        val minutes = ((now - then) / 60_000).coerceAtLeast(0)
        val days = ChronoUnit.DAYS.between(dayOf(then), dayOf(now))
        return when {
            minutes < 1 -> words.getString(R.string.just_now)
            minutes < 60 -> words.getString(R.string.minutes_ago, minutes)
            days == 0L -> words.getString(R.string.hours_ago, minutes / 60)
            days == 1L -> words.getString(R.string.yesterday)
            else -> day(dayOf(then))
        }
    }

    private val fullDay = DateTimeFormatter.ofPattern("d MMM yyyy", locale)

    /** `Hari ini`, `Kemarin`, `12 hari lalu`, and the date after a month. */
    fun daysAgo(at: String, now: Long): String {
        val day = dayOf(millis(at))
        val days = ChronoUnit.DAYS.between(day, dayOf(now))
        return when {
            days <= 0 -> words.getString(R.string.today)
            days == 1L -> words.getString(R.string.yesterday)
            days <= 30 -> words.getString(R.string.days_ago, days)
            else -> fullDay.format(day)
        }
    }

    /** `12 Agu 2026` */
    fun fullDay(at: String): String = fullDay(dayOf(millis(at)))
    fun fullDay(day: LocalDate): String = fullDay.format(day)

    fun employees(value: Long): String =
        words.getQuantityString(R.plurals.employees_count, if (value == 1L) 1 else 2, count(value))

    /** Today a clock time, then the day. */
    fun recent(at: String, now: Long): String =
        if (dayOf(millis(at)) == dayOf(now)) clock(millis(at)) else ago(at, now)

    /** `Hari ini`, `Kemarin`, `9 Desember`, and the year once it is another one. */
    fun heading(day: LocalDate, today: LocalDate): String = when {
        day == today -> words.getString(R.string.today)
        day == today.minusDays(1) -> words.getString(R.string.yesterday)
        day.year == today.year -> longDay.format(day)
        else -> longDayYear.format(day)
    }

    fun day(at: Long): LocalDate = dayOf(at, zone)

    fun people(value: Long): String =
        words.getQuantityString(R.plurals.people, if (value == 1L) 1 else 2, count(value))

    /** `4 menit`, for a sentence that goes on. */
    fun span(span: Span): String = "${count(span.value)} ${unit(span)}"

    fun unit(span: Span): String = words.getQuantityString(
        when (span.unit) {
            Span.Unit.Minutes -> R.plurals.minutes
            Span.Unit.Hours -> R.plurals.hours
            Span.Unit.Days -> R.plurals.days
        },
        if (span.value == 1L) 1 else 2,
    )

    /** After too many attempts: when the next one is let through, if the server said so. */
    fun tooOften(seconds: Int?): String = when {
        seconds == null || seconds <= 0 -> words.getString(R.string.too_often)
        seconds < 60 -> words.getString(R.string.too_often_seconds, seconds)
        else -> words.getString(R.string.too_often_minutes, (seconds + 59) / 60)
    }
}

/**
 * This context in the language chosen for the app. Without a screen the phone sometimes hands the
 * application its own language instead, and widgets and notifications have no screen.
 */
fun Context.inAppLanguage(): Context {
    if (Build.VERSION.SDK_INT < 33 || this !is Application) return this
    val chosen = getSystemService(LocaleManager::class.java).applicationLocales
    if (chosen.isEmpty || chosen == resources.configuration.locales) return this
    return createConfigurationContext(Configuration(resources.configuration).apply { setLocales(chosen) })
}

/** For a sentence that goes on: `Kemarin` becomes `kemarin`, `9 Des` stays. */
fun String.lowerFirst() = replaceFirstChar(Char::lowercaseChar)

val LocalSay = staticCompositionLocalOf<Say> { error("no words yet") }

@Composable
fun rememberSay(): Say {
    val context = LocalContext.current
    val configuration = LocalConfiguration.current
    return remember(configuration, ZoneId.systemDefault()) { Say(context.resources) }
}
