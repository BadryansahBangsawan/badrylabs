package com.badrylabs.hq

import android.app.UiAutomation
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.LocaleList
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.view.View
import android.view.View.MeasureSpec.EXACTLY
import android.view.View.MeasureSpec.makeMeasureSpec
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.core.os.bundleOf
import androidx.glance.ExperimentalGlanceApi
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.composeForPreview
import androidx.test.platform.app.InstrumentationRegistry
import com.badrylabs.hq.api.AppSlug
import com.badrylabs.hq.api.OverviewApp
import com.badrylabs.hq.data.Screen
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.widget.HqWidget
import com.badrylabs.hq.widget.StatusWidget
import com.badrylabs.hq.widget.StatusWidgetReceiver
import com.badrylabs.hq.widget.StoriesWidget
import com.badrylabs.hq.widget.StoriesWidgetReceiver
import com.badrylabs.hq.widget.WeekWidget
import com.badrylabs.hq.widget.WeekWidgetReceiver
import java.io.File
import kotlin.reflect.KClass
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test

/** The widgets as the launcher gets them, and on a home screen of the test's own. */
@OptIn(ExperimentalGlanceApi::class)
class WidgetTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val app = instrumentation.targetContext.applicationContext as TestApp
    private val large = DpSize(350.dp, 202.dp)
    private val square = DpSize(167.dp, 167.dp)
    private var host: AppWidgetHost? = null

    @Before
    fun clean() = runBlocking {
        app.server.reset()
        app.session.end()
        app.server.requests.clear()
    }

    @After
    fun takeDown() {
        host?.deleteHost()
    }

    private fun signIn() = runBlocking { app.session.start("token") }

    private fun fill() = runBlocking {
        app.repository.refresh(Screens.overview())
        app.repository.refresh(Screens.stories())
    }

    /** As if everything had arrived so long ago. */
    private fun age(minutes: Long) = runBlocking {
        age(Screens.overview(), minutes)
        age(Screens.stories(), minutes)
    }

    private suspend fun <T> age(screen: Screen<T>, minutes: Long) {
        val stored = app.repository.stored(screen)!!
        app.repository.put(screen, stored.value, stored.at - minutes * 60_000)
    }

    private fun view(widget: HqWidget<*>, size: DpSize, context: Context = app): View {
        val views = runBlocking { widget.compose(context, size = size) }
        return laidOut(size, context) { views.apply(context, it) }
    }

    private fun laidOut(size: DpSize, context: Context, make: (FrameLayout) -> View): View {
        lateinit var view: View
        instrumentation.runOnMainSync {
            val frame = FrameLayout(context)
            view = make(frame)
            frame.addView(view)
            val density = context.resources.displayMetrics.density
            val (w, h) = (size.width.value * density).toInt() to (size.height.value * density).toInt()
            frame.measure(makeMeasureSpec(w, EXACTLY), makeMeasureSpec(h, EXACTLY))
            frame.layout(0, 0, w, h)
        }
        return view
    }

    private fun View.said(): List<String> = listOfNotNull(contentDescription?.toString()?.ifEmpty { null }) +
        if (this is ViewGroup) (0 until childCount).flatMap { getChildAt(it).said() } else emptyList()

    private fun says(widget: HqWidget<*>, size: DpSize = square, context: Context = app) = view(widget, size, context).said().single()

    private fun in_(language: String, scale: Float = 1f, night: Boolean = false): Context = app.createConfigurationContext(
        Configuration(app.resources.configuration).apply {
            setLocales(LocaleList.forLanguageTags(language))
            fontScale = scale
            uiMode = uiMode and Configuration.UI_MODE_NIGHT_MASK.inv() or
                if (night) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
        },
    )

    @Test
    fun theySayWhatIsStoredAndAskNobody() {
        signIn()
        fill()
        app.server.requests.clear()
        assertEquals("42 orang minggu ini", says(WeekWidget(), large))
        assertTrue(says(StatusWidget()).startsWith("Semua jalan, Dicek "))
        assertEquals("1 cerita belum dibaca", says(StoriesWidget()))
        assertEquals("1 story unread", says(StoriesWidget(), context = in_("en")))
        assertEquals("42 people this week", says(WeekWidget(), large, in_("en")))
        assertEquals(emptyList<String>(), app.server.requests)
    }

    @Test
    fun signedOutAndWithoutDataTheySayThat() {
        for (widget in listOf(WeekWidget(), StatusWidget(), StoriesWidget())) assertEquals("Belum masuk, ketuk buat masuk", says(widget))
        signIn()
        for (widget in listOf(WeekWidget(), StatusWidget(), StoriesWidget())) assertEquals("Belum ada data, ketuk buat muat", says(widget))
    }

    @Test
    fun anOutageNamesTheAppAndSinceWhen() {
        app.server.overview = Sample.down(app.server.overview)
        signIn()
        fill()
        assertTrue(says(StatusWidget()).startsWith("CatatKerja mati, Sejak "))
        app.server.overview = app.server.overview.copy(apps = app.server.overview.apps.map { if (it.slug == AppSlug.catatsaldo) it.copy(status = OverviewApp.Status.down) else it })
        fill()
        assertTrue(says(StatusWidget()).startsWith("2 app mati, Sejak "))
    }

    @Test
    fun oldDataShowsItsTimeAndClaimsNothingAboutNow() {
        app.server.overview = Sample.down(app.server.overview)
        signIn()
        fill()
        age(minutes = 3 * 24 * 60)
        for (widget in listOf(WeekWidget(), StatusWidget(), StoriesWidget())) assertTrue(says(widget), " data " in says(widget))
        assertTrue(says(StatusWidget()).startsWith("Belum ada kabar"))
    }

    @Test
    fun noWidgetHoldsWordsOrTheNameOfAStory() {
        signIn()
        fill()
        for (size in listOf(square, large, DpSize(57.dp, 57.dp))) {
            val said = says(StoriesWidget(), size)
            for (story in app.server.stories) for (secret in listOf(story.name, story.text, story.contact)) assertFalse(secret in said)
        }
    }

    @Test
    fun aTapOpensWhatTheWidgetIsAbout() {
        app.server.overview = Sample.down(app.server.overview)
        signIn()
        fill()
        val places = listOf(
            WeekWidget() to Destination.Overview,
            StatusWidget() to Destination.ServerDown(AppSlug.catatkerja, null),
            StoriesWidget() to Destination.Stories,
        )
        for ((widget, to) in places) {
            val monitor = instrumentation.addMonitor(MainActivity::class.java.name, null, false)
            val view = view(widget, square)
            instrumentation.runOnMainSync { assertTrue(view.clickable().performClick()) }
            val opened = monitor.waitForActivityWithTimeout(10_000)
            instrumentation.removeMonitor(monitor)
            assertEquals(DeepLink.of(to), opened?.intent?.data)
            instrumentation.runOnMainSync { opened.finish() }
            instrumentation.waitForIdleSync()
        }
    }

    private fun View.clickable(): View = clickableOrNull()!!
    private fun View.clickableOrNull(): View? = if (hasOnClickListeners()) this else {
        (this as? ViewGroup)?.let { group -> (0 until group.childCount).firstNotNullOfOrNull { group.getChildAt(it).clickableOrNull() } }
    }

    // On a home screen

    private fun shell(command: String) = ParcelFileDescriptor.AutoCloseInputStream(
        instrumentation.getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES).executeShellCommand(command),
    ).use { it.readBytes().decodeToString() }

    private fun place(receiver: KClass<*>, size: DpSize = square): AppWidgetHostView {
        shell("appwidget grantbind --package ${app.packageName} --user 0")
        val manager = AppWidgetManager.getInstance(app)
        lateinit var view: AppWidgetHostView
        instrumentation.runOnMainSync {
            val home = host ?: AppWidgetHost(app, 7).also {
                host = it
                it.startListening()
            }
            val id = home.allocateAppWidgetId()
            val (w, h) = size.width.value.toInt() to size.height.value.toInt()
            val options = bundleOf(
                AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH to w, AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH to w,
                AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT to h, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT to h,
            )
            assertTrue(manager.bindAppWidgetIdIfAllowed(id, ComponentName(app, receiver.java), options))
            view = home.createView(app, id, manager.getAppWidgetInfo(id))
        }
        return view
    }

    private fun AppWidgetHostView.comesToSay(words: String) {
        val end = SystemClock.uptimeMillis() + 15_000
        var said = emptyList<String>()
        while (SystemClock.uptimeMillis() < end) {
            instrumentation.runOnMainSync { said = said() }
            if (said.any { words in it }) return
            SystemClock.sleep(50)
        }
        throw AssertionError("\"$words\" never came, only $said")
    }

    @Test
    fun onTheHomeScreenTheyFollowARefreshAndEmptyWhenSigningOut() {
        val week = place(WeekWidgetReceiver::class, large)
        val status = place(StatusWidgetReceiver::class)
        val stories = place(StoriesWidgetReceiver::class)
        stories.comesToSay("Belum masuk")
        signIn()
        // What a push starts as well, see PushTest.
        runBlocking { app.refreshJob.run() }
        week.comesToSay("42 orang")
        status.comesToSay("Semua jalan")
        stories.comesToSay("1 cerita")

        app.server.overview = Sample.down(app.server.overview)
        app.server.stories = app.server.stories.map { it.copy(state = com.badrylabs.hq.api.StoryState.NEW) }
        runBlocking { app.refreshJob.run() }
        status.comesToSay("CatatKerja mati")
        stories.comesToSay("3 cerita")

        val left = SystemClock.uptimeMillis()
        runBlocking { app.session.end() }
        for (widget in listOf(week, status, stories)) widget.comesToSay("Belum masuk")
        assertTrue("signing out took too long to show", SystemClock.uptimeMillis() - left < 5_000)
    }

    @Test
    fun theirPicturesNameNobodyAndCarryTheRealShape() = runBlocking {
        for (widget in listOf(WeekWidget(), StatusWidget(), StoriesWidget())) {
            val views = widget.composeForPreview(app, android.appwidget.AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN)
            instrumentation.runOnMainSync { assertTrue(views.apply(app, FrameLayout(app)).said().single().isNotBlank()) }
        }
        val known = AppWidgetManager.getInstance(app).installedProviders.filter { it.provider.packageName == app.packageName }
        assertEquals(3, known.size)
        for (info in known) {
            assertEquals(30 * 60 * 1000, info.updatePeriodMillis)
            assertTrue(info.loadDescription(app)!!.isNotBlank())
        }
    }

    /** Pictures of every state: `-e gallery <folder>`. */
    @Test
    fun pictures() {
        val folder = InstrumentationRegistry.getArguments().getString("gallery")
        assumeTrue(folder != null)
        fun shot(name: String, all: DpSize? = null, scale: Float = 1f, language: String = "id") {
            for (night in listOf(false, true)) {
                val context = in_(language, scale, night)
                val views = listOf(WeekWidget(), StatusWidget(), StoriesWidget()).mapIndexed { i, widget -> view(widget, all ?: if (i == 0) large else square, context) }
                val gap = 32
                val picture = Bitmap.createBitmap(views.sumOf { it.width + gap } + gap, views.maxOf { it.height } + 2 * gap, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(picture).apply { drawColor(0xFF26282C.toInt()) }
                var x = gap
                instrumentation.runOnMainSync {
                    for (view in views) {
                        canvas.save()
                        canvas.translate(x.toFloat(), gap.toFloat())
                        view.draw(canvas)
                        canvas.restore()
                        x += view.width + gap
                    }
                }
                File(app.getExternalFilesDir(folder), "widget-$name-${if (night) "gelap" else "terang"}.png").outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
            }
        }
        // What phones before Android 15 show in their list of widgets.
        for (language in listOf("id", "en")) for ((name, widget) in listOf("week" to WeekWidget(), "status" to StatusWidget(), "stories" to StoriesWidget())) {
            val context = in_(language)
            val size = if (name == "week") large else square
            val views = runBlocking { widget.composeForPreview(context, android.appwidget.AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN) }
            val view = laidOut(size, context) { views.apply(context, it) }
            val picture = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            instrumentation.runOnMainSync { view.draw(Canvas(picture)) }
            File(app.getExternalFilesDir(folder), "preview-$name-$language.png").outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
        shot("keluar")
        signIn()
        shot("belum-ada-data")
        app.server.stories = app.server.stories.map { it.copy(state = com.badrylabs.hq.api.StoryState.NEW) }
        fill()
        shot("gambar")
        shot("inggris", language = "en")
        shot("teks-200", scale = 2f)
        shot("terkecil", DpSize(57.dp, 57.dp))
        shot("rendah", DpSize(170.dp, 70.dp))
        shot("rendah-200", DpSize(170.dp, 70.dp), scale = 2f)
        shot("sempit", DpSize(80.dp, 170.dp))
        shot("terbesar", DpSize(420.dp, 420.dp))
        app.server.stories = emptyList()
        app.server.overview = Sample.down(app.server.overview).let { all ->
            all.copy(headline = all.headline.copy(activeThisWeek = 1_284_350), apps = all.apps.map { if (it.slug == AppSlug.catatkerja) it.copy(name = "CatatKerja Perusahaan Nusantara") else it })
        }
        fill()
        shot("angka-besar-nama-panjang")
        shot("angka-besar-nama-panjang-200", scale = 2f)
        app.server.overview = Sample.down(Sample.overview())
        fill()
        shot("mati")
        age(minutes = 26 * 60)
        shot("data-lama")
        shot("data-lama-200", scale = 2f)
        app.server.overview = Sample.firstDay(Sample.overview())
        fill()
        shot("hari-pertama")
    }
}
