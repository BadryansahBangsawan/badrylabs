package com.badrylabs.hq.control

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.badrylabs.hq.R
import com.badrylabs.hq.api.HqJson
import com.badrylabs.hq.api.OpsAccount
import com.badrylabs.hq.api.OpsAction
import com.badrylabs.hq.api.OpsAppSlug
import com.badrylabs.hq.api.OpsOrganization
import com.badrylabs.hq.api.OpsOrganizationDetail
import com.badrylabs.hq.api.OpsRow
import com.badrylabs.hq.ui.Say
import kotlinx.serialization.Serializable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * The buttons and words of the app beside those of the web dashboard. `apps/android/test/actions.test.ts`
 * writes the file and fails when the web moves on without it.
 */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "in-rID")
class DeedTest {
    @Serializable
    data class Offer(
        val action: OpsAction,
        val label: String,
        val title: String,
        val text: String,
        val busy: String,
        val danger: Boolean,
        val typed: Typed?,
        val done: String,
    )

    @Serializable
    data class Typed(val label: String, val name: String)

    @Serializable
    private data class Case<R>(val app: OpsAppSlug, val row: R, val limits: OpsOrganizationDetail.Limits? = null, val actions: List<Offer>)

    @Serializable
    private data class Web(val businesses: List<Case<OpsOrganization>>, val people: List<Case<OpsAccount>>)

    private val context = ApplicationProvider.getApplicationContext<Context>()
    private val web = HqJson.decodeFromString<Web>(javaClass.getResource("/web-actions.json")!!.readText())

    private fun offers(case: Case<out OpsRow>) = deedsOf(case.app, case.row, case.limits).map { deed ->
        val app = case.app
        val ask = askOf(app, deed, case.row, context.getString(R.string.this_account), case.limits)
        val say = Say(context.resources)
        Offer(
            ask.action,
            context.getString(deed.label),
            context.getString(deed.title, ask.who),
            context.getString(deed.textIn(app), ask.who, say.count(ask.employees), ask.email.orEmpty(), say.count(ask.branches)),
            context.getString(deed.busy),
            deed.danger,
            deed.typed?.let { Typed(context.getString(it), ask.typed!!) },
            context.getString(deed.done, ask.who),
        )
    }

    @Test
    fun `a business offers what the web dashboard offers`() {
        assertEquals(4, web.businesses.size)
        for (case in web.businesses) assertEquals("${case.row}", case.actions, offers(case))
    }

    @Test
    fun `a person offers what the web dashboard offers`() {
        assertEquals(32, web.people.size)
        for (case in web.people) assertEquals("${case.app} ${case.row}", case.actions, offers(case))
    }

    @Test
    fun `every deed is among them`() {
        val offered = (web.businesses + web.people).flatMap { deedsOf(it.app, it.row, it.limits) }.toSet()
        assertTrue("${Deed.entries - offered}", offered.containsAll(Deed.entries))
    }
}
