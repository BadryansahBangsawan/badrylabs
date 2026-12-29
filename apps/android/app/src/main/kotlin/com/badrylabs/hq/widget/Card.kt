package com.badrylabs.hq.widget

import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Path
import android.text.StaticLayout
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.DpSize
import com.badrylabs.hq.api.DayValue
import com.badrylabs.hq.ui.Colors
import com.badrylabs.hq.ui.Light
import com.badrylabs.hq.ui.Pen
import com.badrylabs.hq.ui.at
import com.badrylabs.hq.ui.inkWidth
import com.badrylabs.hq.ui.isCut
import com.badrylabs.hq.ui.pointsOf
import kotlin.math.min
import kotlin.math.sqrt

/**
 * A widget as it is drawn. A widget cannot load Geist, so its words are drawn here and read out as
 * one sentence. What changes with dark mode is a mask that the launcher colours by itself; only
 * [colored] has colours of its own.
 */
class Card(resources: Resources, size: DpSize, drawn: DpSize) {
    private val density = resources.displayMetrics.density

    /** On a widget larger than the drawing everything grows with it. */
    private val grown = min(size.width / drawn.width, size.height / drawn.height).coerceIn(1f, 1.6f)
    private val width = (size.width.value / grown).coerceAtLeast(40f)
    private val height = (size.height.value / grown).coerceAtLeast(40f)

    /** Pixels per dp, less for a widget so large that its pictures would not reach the launcher. */
    private val scale = density * grown * min(1f, sqrt(MAX_PIXELS / (width * height * density * density * grown * grown)))
    private val fontScale = resources.configuration.fontScale
    private val pens = Words(resources)

    class Layer(val picture: Bitmap, val color: ((Colors) -> Color)?)

    private val made = LinkedHashMap<String, Pair<Layer, Canvas>>()

    /** From the back to the front: the ball lies on the line, and the line on its area. */
    val layers: List<Layer> get() = made.entries.sortedBy { ORDER.indexOf(it.key) }.map { it.value.first }

    private fun layer(name: String, color: ((Colors) -> Color)?, draw: (Canvas) -> Unit) {
        val (_, canvas) = made.getOrPut(name) {
            val config = if (color == null) Bitmap.Config.ARGB_8888 else Bitmap.Config.ALPHA_8
            val picture = Bitmap.createBitmap((width * scale).toInt(), (height * scale).toInt(), config)
            Layer(picture, color) to Canvas(picture).apply { scale(this@Card.scale, this@Card.scale) }
        }
        draw(canvas)
    }

    private fun ink(draw: (Canvas) -> Unit) = layer("ink", { it.ink }, draw)
    private fun second(draw: (Canvas) -> Unit) = layer("second", { it.inkSecond }, draw)
    private fun colored(draw: (Canvas) -> Unit) = layer("colored", null, draw)

    /** All sizes are in dp: the canvas is scaled. */
    private class Words(private val resources: Resources) {
        fun of(text: String, size: Float, room: Float, strong: Boolean = true, lines: Int = 1, spacing: Float = 0f) =
            Pen.words(resources, text, size, room.toInt(), strong, lines, spacing)
    }

    /** The number of the week, its [line] and today's ball. [note] is the time of old data. */
    fun week(number: String, label: String, note: String?, line: List<DayValue>) {
        val flat = height < 120
        if (flat && width < 130) return alone(number)
        val side = if (width < 180) 16f else 22f
        val head = head(number, label, note, side, flat)
        if (flat) return
        val ball = 13f
        val right = width - if (width < 180) 24f else 30f
        val points = pointsOf(line)
        // A ball at zero lies on the ground instead of in it.
        val bottom = height - if (points.last().y > 0.7f) 9f + ball else 9f
        val top = maxOf(height * 0.7f, head + ball + 6).coerceAtMost(bottom - 4)
        val spots = points.map { (it.x * right) to (top + it.y * (bottom - top)) }
        val curve = Path().apply {
            moveTo(0f, spots.first().second)
            spots.zipWithNext { (ax, ay), (bx, by) -> cubicTo((ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by) }
            if (spots.size == 1) lineTo(right, spots[0].second)
        }
        val area = Path(curve).apply {
            lineTo(right, height - 8)
            lineTo(0f, height - 8)
            close()
        }
        val corner = CORNER / grown
        val round = Path().apply { addRoundRect(0f, 0f, width, height, corner, corner, Path.Direction.CW) }
        layer("area", { it.chartArea }) {
            it.save()
            it.clipPath(round)
            it.drawPath(area, Pen.paint())
            it.restore()
        }
        val pen = { canvas: Canvas ->
            canvas.save()
            canvas.clipPath(round)
            canvas.drawPath(curve, Pen.line(BLACK, 3f))
            canvas.restore()
        }
        if (note == null) ink(pen) else second(pen)
        colored { it.drawCircle(right, spots.last().second, ball, Pen.paint(Light.today.toArgb())) }
    }

    /** Only the number, where nothing else has room. */
    private fun alone(number: String) {
        val sizes = generateSequence(min(40f, height * 0.5f)) { it - 1 }.takeWhile { it > 10 }
        val big = sizes.map { pens.of(number, it, 4_000f, spacing = -0.03f) }.let { all -> all.find { it.inkWidth <= width * 0.76f } ?: all.last() }
        ink { big.at(it, (width - big.inkWidth) / 2, (height - big.height) / 2f) }
    }

    private class Fit(val number: StaticLayout, val label: StaticLayout, val note: StaticLayout?, val beside: Boolean, val logo: Boolean) {
        val below get() = label.height + (note?.height ?: 0)
    }

    /** Draws the number with its label and returns where it ends. */
    private fun head(number: String, label: String, note: String?, side: Float, flat: Boolean): Float {
        val room = width - 2 * side
        val most = if (flat) height - 16 else height * 0.44f
        fun fit(size: Float, words: Float, beside: Boolean, logo: Boolean): Fit? {
            val free = room - if (logo) TILE + 12 else 0f
            val big = pens.of(number, size, 4_000f, spacing = -0.03f)
            val left = if (beside) free - big.inkWidth - 12 else free
            val text = pens.of(label, 14 * words, left.coerceAtLeast(1f), lines = if (beside) 1 else 2)
            val old = note?.let { pens.of(it, 13 * words, left.coerceAtLeast(1f), strong = false) }
            val fit = Fit(big, text, old, beside, logo)
            val high = if (beside) maxOf(big.height * 0.86f, fit.below.toFloat()) else big.height * 0.86f + fit.below
            return fit.takeIf { left > 8 && big.inkWidth <= free && high <= most && !text.isCut && !text.breaksAWord(label) && old?.isCut != true }
        }
        val sizes = generateSequence(66f) { it - 4 }.takeWhile { it >= 22 }
        val scales = generateSequence(fontScale) { it - 0.1f }.takeWhile { it >= 0.7f }
        var chosen: Fit? = null
        search@ for (words in scales) for ((beside, logo) in listOf(true to true, true to false, false to false)) {
            // A number that got small beside its label is better above it.
            for (size in sizes) if (!beside || size >= 38 || flat) chosen = chosen ?: fit(size, words, beside, logo)
            if (chosen != null) break@search
        }
        val fit = chosen ?: Fit(pens.of(number, 26f, room, spacing = -0.03f), pens.of(label, 12f, room, lines = 2), null, beside = false, logo = false)
        val base = fit.number.getLineBaseline(0).toFloat()
        val total = if (fit.beside) fit.number.height.toFloat() else fit.number.height * 0.86f + fit.below
        val top = if (flat) (height - total) / 2 else TOP - fit.number.height * 0.14f
        ink { fit.number.at(it, side - 1, top) }
        val x = if (fit.beside) side + fit.number.inkWidth + 11 else side
        // The last line of the words stands on the line of the number.
        val last = fit.note ?: fit.label
        var y = if (fit.beside) top + base - last.getLineBaseline(0) - if (fit.note == null) 0 else fit.label.height else top + base + 4
        ink { fit.label.at(it, x, y) }
        y += fit.label.height
        fit.note?.let { note -> second { note.at(it, x, y) } }
        if (fit.logo) colored { Pen.tile(it, null, width - side - TILE, if (flat) (height - TILE) / 2 else 31f, TILE) }
        return if (fit.beside) top + base else y + (fit.note?.height ?: 0)
    }

    /**
     * An icon over a title and a line; beside them where the widget is low, alone where it is tiny.
     * [name] is the part of the title that may be cut short, so that the rest of it stays.
     */
    fun small(icon: ImageVector?, tint: ((Colors) -> Color), title: String, line: String, tiny: String?, name: String? = null, inks: Pair<(Colors) -> Color, (Colors) -> Color> = Pair({ it.ink }, { it.inkSecond })) {
        val pad = min(20f, min(width, height) * 0.18f)
        val low = height < 120
        val sign = { x: Float, y: Float, size: Float ->
            if (icon == null) colored { Pen.tile(it, null, x, y, size) } else layer("icon", tint) { Pen.mark(it, icon, x, y, size) }
        }
        if (low && width < 130) {
            val size = min(30f, min(width, height) * 0.45f)
            val count = tiny?.let { pens.of(it, min(24f, height * 0.36f), width - pad - size) }
            val all = size + if (count == null) 0f else count.inkWidth + 6
            sign((width - all) / 2, (height - size) / 2, size)
            if (count != null) layer("title", inks.first) { count.at(it, (width - all) / 2 + size + 6, (height - count.height) / 2f) }
            return
        }
        val mark = if (icon == null) 28f else 26f
        val x = if (low) pad + mark + 12 else pad
        val room = width - x - pad
        val high = height - 2 * pad - if (low) 0f else mark + 8
        var head: StaticLayout
        var text: StaticLayout
        var words = fontScale
        // Large words first take a second line, then get smaller until everything is there.
        while (true) {
            head = pens.of(title, 18 * words, room, lines = 2, spacing = -0.015f)
            text = pens.of(line, 13 * words, room, strong = false, lines = 2)
            if (words <= 0.8f || !head.isCut && !text.isCut && head.height + text.height <= high && !head.breaksAWord(title)) break
            words -= 0.05f
        }
        var kept = name.orEmpty()
        while (head.isCut && kept.length > 1) {
            kept = kept.dropLast(1)
            head = pens.of(title.replace(name!!, "${kept.trim()}…"), 18 * words, room, lines = 2, spacing = -0.015f)
        }
        val total = head.height + text.height + 2f
        val showsLine = total <= high + 4
        val y = if (low) (height - if (showsLine) total else head.height.toFloat()) / 2 else height - pad + 1 - if (showsLine) total else head.height.toFloat()
        sign(pad, if (low) (height - mark) / 2 else pad, mark)
        layer("title", inks.first) { head.at(it, x, y) }
        if (showsLine) layer("line", inks.second) { text.at(it, x, y + head.height + 2) }
    }

    private fun StaticLayout.breaksAWord(text: String) =
        (0 until lineCount - 1).any { !text[getLineEnd(it) - 1].isWhitespace() }

    private companion object {
        val ORDER = listOf("area", "second", "ink", "icon", "title", "line", "colored")
        const val CORNER = 36f
        const val TILE = 34f
        const val TOP = 22f
        const val MAX_PIXELS = 1_500_000f
        const val BLACK = android.graphics.Color.BLACK
    }
}
