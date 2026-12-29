package com.badrylabs.hq.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.core.content.edit
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.PreviewSizeMode
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.ContentScale
import androidx.glance.layout.fillMaxSize
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import com.badrylabs.hq.HqApp
import com.badrylabs.hq.R
import com.badrylabs.hq.api.DayValue
import com.badrylabs.hq.data.Screens
import com.badrylabs.hq.nav.DeepLink
import com.badrylabs.hq.nav.Destination
import com.badrylabs.hq.ui.Colors
import com.badrylabs.hq.ui.Dark
import com.badrylabs.hq.ui.Icons
import com.badrylabs.hq.ui.Light
import com.badrylabs.hq.ui.Say
import com.badrylabs.hq.ui.inAppLanguage
import com.badrylabs.hq.ui.lowerFirst
import java.time.LocalDate
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first

/** A widget that shows a [Face] of what the phone has stored. It never asks hq. */
abstract class HqWidget<T> : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact

    protected abstract fun faces(app: HqApp): Flow<Face<T>>

    /** What the drawing shows, for the list of widgets. */
    protected abstract val sample: T
    protected abstract val sampleSize: DpSize
    override val previewSizeMode: PreviewSizeMode get() = SizeMode.Responsive(setOf(sampleSize))

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val faces = faces(context.applicationContext as HqApp)
        val first = faces.first()
        provideContent {
            val face by faces.collectAsState(first)
            Shown(face)
        }
    }

    override suspend fun providePreview(context: Context, widgetCategory: Int) =
        provideContent { Shown(Face.Of(sample, SAMPLE_AT, old = false)) }

    /** The picture, what it says and where a tap leads. */
    class Sheet(val card: Card, says: String, val to: Destination, @get:DrawableRes val page: Int = R.drawable.widget_page) {
        val says = says.replace("\n", ", ")
    }

    protected abstract fun draw(face: Face<T>, card: Card, context: Context, say: Say): Sheet

    @Composable
    private fun Shown(face: Face<T>) {
        val context = LocalContext.current.inAppLanguage()
        val sheet = draw(face, Card(context.resources, LocalSize.current, sampleSize), context, Say(context.resources))
        Box(
            GlanceModifier.fillMaxSize().appWidgetBackground().background(ImageProvider(sheet.page)).cornerRadius(36.dp)
                .clickable(actionStartActivity(DeepLink.intent(context, sheet.to)))
                .semantics { contentDescription = sheet.says },
            Alignment.Center,
        ) {
            for (layer in sheet.card.layers) {
                val color = layer.color
                Image(
                    ImageProvider(layer.picture), null, GlanceModifier.fillMaxSize(), ContentScale.Fit,
                    color?.let { ColorFilter.tint(ColorProvider(it(Light), it(Dark))) },
                )
            }
        }
    }

    protected fun signedOut(card: Card, context: Context): Sheet {
        val title = context.getString(R.string.widget_sign_in)
        val line = context.getString(R.string.widget_sign_in_line)
        card.small(null, { it.ink }, title, line, null)
        return Sheet(card, "$title, $line", Destination.Overview)
    }

    protected fun waiting(card: Card, context: Context, to: Destination): Sheet {
        val title = context.getString(R.string.widget_no_data)
        val line = context.getString(R.string.widget_no_data_line)
        card.small(Icons.Clock, { it.inkSecond }, title, line, null)
        return Sheet(card, "$title, $line", to)
    }

    protected fun dataOf(face: Face.Of<*>, context: Context, say: Say): String {
        val at = java.time.Instant.ofEpochMilli(face.at).toString()
        return context.getString(R.string.widget_data_of, say.recent(at, System.currentTimeMillis()).lowerFirst())
    }

    protected companion object {
        /** 20.43, the evening of the drawing. */
        val SAMPLE_AT: Long = LocalDate.of(2026, 12, 29).atTime(20, 43).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
    }
}

class WeekWidget : HqWidget<Week>() {
    override fun faces(app: HqApp) = combine(app.session.signedIn, app.repository.kept(Screens.overview())) { signedIn, stored ->
        faceOf(signedIn, stored, System.currentTimeMillis(), ::weekOf)
    }

    override val sampleSize = DpSize(350.dp, 202.dp)
    override val sample get() = Week(
        42,
        listOf(17, 19, 20, 21, 20, 14, 6, 20, 22, 16, 23, 24, 15, 7, 22, 25, 26, 24, 25, 17, 8, 24, 27, 26, 28, 24, 14, 9, 29, 31)
            .mapIndexed { i, value -> DayValue(LocalDate.of(2026, 11, 30).plusDays(i.toLong()).toString(), value.toLong()) },
    )

    override fun draw(face: Face<Week>, card: Card, context: Context, say: Say): Sheet = when (face) {
        Face.SignedOut -> signedOut(card, context)
        Face.Waiting -> waiting(card, context, Destination.Overview)
        is Face.Of -> {
            val active = face.value.active
            val label = context.getString(R.string.widget_this_week)
            val old = if (face.old) dataOf(face, context, say) else null
            card.week(active?.let(say::short) ?: "–", label, old, face.value.line)
            val says = if (active == null) context.getString(R.string.no_user_number) else "${say.people(active)} $label"
            Sheet(card, listOfNotNull(says, old).joinToString(), Destination.Overview)
        }
    }
}

class StatusWidget : HqWidget<Status>() {
    override fun faces(app: HqApp) = combine(app.session.signedIn, app.repository.kept(Screens.overview())) { signedIn, stored ->
        faceOf(signedIn, stored, System.currentTimeMillis(), ::statusOf)
    }

    override val sampleSize = DpSize(167.dp, 167.dp)
    override val sample get() = Status.Running(SAMPLE_AT)

    override fun draw(face: Face<Status>, card: Card, context: Context, say: Say): Sheet = when (face) {
        Face.SignedOut -> signedOut(card, context)
        Face.Waiting -> waiting(card, context, Destination.Alerts)
        is Face.Of -> {
            val status = face.value
            fun since(at: Long): String {
                val then = java.time.Instant.ofEpochMilli(at).toString()
                return context.getString(R.string.down_since, say.recent(then, System.currentTimeMillis()).lowerFirst())
            }
            val (title, line) = when {
                // What was true an hour ago is not claimed now.
                face.old -> context.getString(R.string.widget_no_news) to dataOf(face, context, say)
                status is Status.Down -> context.getString(R.string.app_is_down, status.name) to since(status.since)
                status is Status.SeveralDown -> context.getString(R.string.widget_apps_down, status.count) to since(status.since)
                status is Status.Unchecked -> context.getString(R.string.state_unknown) to
                    status.names.joinToString().ifEmpty { context.getString(R.string.widget_no_data_line) }
                else -> context.getString(R.string.widget_all_running) to
                    context.getString(R.string.checked, say.clock((status as Status.Running).checkedAt))
            }
            val (icon, tint) = when {
                face.old || status is Status.Unchecked -> Icons.Clock to { c: Colors -> c.inkSecond }
                status is Status.Running -> Icons.CircleCheck to { c: Colors -> c.ok }
                else -> Icons.ZapOff to { c: Colors -> c.danger }
            }
            card.small(icon, tint, title, line, null, name = (status as? Status.Down)?.name)
            Sheet(card, "$title, $line", if (face.old) Destination.Alerts else status.destination)
        }
    }
}

class StoriesWidget : HqWidget<Long>() {
    override fun faces(app: HqApp) = combine(app.session.signedIn, app.repository.newStories) { signedIn, stored ->
        faceOf(signedIn, stored, System.currentTimeMillis()) { it }
    }

    override val sampleSize = DpSize(167.dp, 167.dp)
    override val sample get() = 3L

    override fun draw(face: Face<Long>, card: Card, context: Context, say: Say): Sheet = when (face) {
        Face.SignedOut -> signedOut(card, context)
        Face.Waiting -> waiting(card, context, Destination.Stories)
        is Face.Of -> {
            val count = face.value
            val old = if (face.old) dataOf(face, context, say) else null
            if (count == 0L) {
                val title = context.getString(R.string.widget_no_stories)
                val line = listOfNotNull(context.getString(R.string.widget_all_read), old).joinToString("\n")
                card.small(Icons.MessageCircle, { it.ink }, title, line, null)
                Sheet(card, "$title, $line", Destination.Stories)
            } else {
                val title = context.resources.getQuantityString(R.plurals.widget_stories_count, if (count == 1L) 1 else 2, say.short(count))
                val line = listOfNotNull(context.getString(R.string.widget_unread), old).joinToString("\n")
                val brand = { c: Colors -> c.brandInk }
                card.small(Icons.MessageCircle, brand, title, line, say.short(count), inks = brand to brand)
                Sheet(card, "$title $line", Destination.Stories, R.drawable.widget_ember)
            }
        }
    }
}

class WeekWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = WeekWidget()
}

class StatusWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = StatusWidget()
}

class StoriesWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = StoriesWidget()
}

object Widgets {
    val receivers = listOf(WeekWidgetReceiver::class, StatusWidgetReceiver::class, StoriesWidgetReceiver::class)

    /** Draws every widget on the home screen again, from what is stored. */
    suspend fun redraw(context: Context) {
        val manager = AppWidgetManager.getInstance(context) ?: return
        val glance = GlanceAppWidgetManager(context)
        for (receiver in receivers) {
            // By the receiver, whose name stays the same when a new version is installed.
            val ids = manager.getAppWidgetIds(ComponentName(context, receiver.java)) ?: continue
            if (ids.isEmpty()) continue
            val widget = receiver.java.getDeclaredConstructor().newInstance().glanceAppWidget
            for (id in ids) {
                try {
                    widget.update(context, glance.getGlanceIdBy(id))
                } catch (_: IllegalArgumentException) {
                    // It was taken off the home screen a moment ago.
                }
            }
        }
    }

    /** Hands the pictures for the list of widgets to the phone, once per version and language. */
    suspend fun publishPreviews(context: Context, store: SharedPreferences, version: Int) {
        if (Build.VERSION.SDK_INT < 35 || AppWidgetManager.getInstance(context) == null) return
        val made = "$version ${context.inAppLanguage().resources.configuration.locales.toLanguageTags()}"
        if (store.getString(PREVIEWS, null) == made) return
        val manager = GlanceAppWidgetManager(context)
        // The phone takes only a few an hour. What it refuses is tried at the next start.
        val all = receivers.map { manager.setWidgetPreviews(it) }
        if (all.all { it == GlanceAppWidgetManager.SET_WIDGET_PREVIEWS_RESULT_SUCCESS }) store.edit { putString(PREVIEWS, made) }
    }

    private const val PREVIEWS = "previews"
}
