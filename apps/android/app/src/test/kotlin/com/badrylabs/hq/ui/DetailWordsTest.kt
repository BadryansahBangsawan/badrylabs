package com.badrylabs.hq.ui

import android.content.Context
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.test.core.app.ApplicationProvider
import com.badrylabs.hq.api.AppDetails
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.OpsMetric
import com.badrylabs.hq.api.OpsSection
import com.badrylabs.hq.control.Filter
import com.badrylabs.hq.control.Shelf
import kotlinx.serialization.Serializable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * The groups, names and icons of the app beside those of the web dashboard.
 * `apps/android/test/details.test.ts` writes the file and fails when the web moves on without it.
 */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "in-rID")
class DetailWordsTest {
    @Serializable
    private data class Said(val key: String, val label: String, val short: String, val icon: String?, val danger: Boolean, val filter: String?, val value: String)

    @Serializable
    private data class SaidGroup(val key: String, val title: String, val side: String?, val shape: String, val metrics: List<Said>)

    @Serializable
    private data class Page(val app: AppSlug, val sections: List<OpsSection>, val groups: List<SaidGroup>, val looks: List<Said>)

    @Serializable
    private data class Business(val sections: List<OpsSection>, val numbers: List<Said>)

    @Serializable
    private data class Number(val value: Double?, val unit: OpsMetric.Unit, val text: String)

    @Serializable
    private data class Event(val label: String, val icon: String)

    @Serializable
    private data class SaidFilter(val value: String, val label: String, val short: String, val counted: String, val fromApp: Boolean)

    @Serializable
    private data class Web(val pages: List<Page>, val business: Business, val numbers: List<Number>, val events: List<Event>, val filters: List<SaidFilter>)

    private val context = ApplicationProvider.getApplicationContext<Context>()
    private val say = Say(context.resources)
    private val web = HqJson.decodeFromString<Web>(javaClass.getResource("/web-details.json")!!.readText())

    /** The name an icon has in [Icons], which is its name on the web too. */
    private val names: Map<ImageVector, String> = Icons::class.java.methods
        .filter { it.returnType == ImageVector::class.java && it.parameterCount == 0 }
        .associate { it.invoke(Icons) as ImageVector to it.name.removePrefix("get") }

    private fun said(metric: OpsMetric, words: MetricWords) = Said(
        metric.key,
        say.name(words),
        say.shortName(words),
        words.icon?.let(names::getValue),
        words.danger,
        words.filter?.wire,
        say.metric(metric.value, metric.unit, words.unit),
    )

    @Test
    fun `an app has the groups of the web dashboard, in its order and words`() {
        assertEquals(4, web.pages.size)
        for (page in web.pages) {
            val (looks, groups) = groupsOf(page.app, page.sections).let { it.looks to it.groups }
            val said = groups.map { group ->
                SaidGroup(
                    group.key,
                    group.title?.let(context::getString) ?: group.own,
                    group.side?.let(context::getString),
                    group.shape.name.lowercase(),
                    group.metrics.map { said(it, wordsOf(group.key, it)) },
                )
            }
            assertEquals("${page.app}", page.groups, said)
            assertEquals("${page.app}", page.looks, looks.map { said(it.metric, wordsOf(it.section, it.metric)) })
        }
    }

    @Test
    fun `a business has the numbers of the web dashboard`() {
        assertEquals(web.business.numbers, businessNumbers(web.business.sections).map { (metric, words) -> said(metric, words) })
    }

    @Test
    fun `numbers are written as on the web dashboard, and no number is a dash`() {
        for (number in web.numbers) assertEquals("$number", number.text, say.metric(number.value, number.unit))
    }

    @Test
    fun `what happened has the icon of the web dashboard`() {
        assertEquals(web.events, web.events.map { Event(it.label, names.getValue(eventIcon(it.label))) })
    }

    @Test
    fun `the lists of businesses are cut down in the same words`() {
        val mine = Filter.of(Shelf.Businesses, wide = true) + Filter.entries.filter { it.fromApp }
        assertEquals(
            web.filters,
            mine.filter { it != Filter.All }.map { SaidFilter(it.wire, context.getString(it.label), context.getString(it.short), context.getString(it.counted!!), it.fromApp) },
        )
    }

    @Test
    fun `an app without a single download was never released`() {
        val issues = AppDetails.Repo.Issues(0, 0, 0)
        val repo = AppDetails.Repo("https://github.com/x/y", "2026-12-29T00:00:00Z", null, null, emptyList(), 0, 0, emptyList(), emptyList(), null, null, emptyList(), issues)
        assertFalse(repo.isReleased)
        assertTrue(repo.copy(downloadsTotal = 1).isReleased)
        assertTrue(repo.copy(versions = listOf(AppDetails.Repo.Version("1.0.0", 0))).isReleased)
    }
}
