package com.badrylabs.hq.ui

import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.VectorPath
import androidx.compose.ui.graphics.vector.toPath
import com.badrylabs.hq.R
import com.badrylabs.hq.api.AppSlug

/** Draws icons, logos and words where Compose cannot: in widgets and notifications. */
object Pen {
    /** [mark] in a square of [size] pixels with its corner at [x], [y]. */
    fun mark(canvas: Canvas, mark: ImageVector, x: Float, y: Float, size: Float) {
        canvas.save()
        canvas.translate(x, y)
        canvas.scale(size / mark.viewportWidth, size / mark.viewportHeight)
        for (part in mark.root) {
            if (part !is VectorPath) continue
            val path = part.pathData.toPath().asAndroidPath()
            path.fillType = if (part.pathFillType == PathFillType.EvenOdd) Path.FillType.EVEN_ODD else Path.FillType.WINDING
            (part.fill as? SolidColor)?.let { canvas.drawPath(path, paint(it.value.toArgb())) }
            (part.stroke as? SolidColor)?.let { canvas.drawPath(path, line(it.value.toArgb(), part.strokeLineWidth)) }
        }
        canvas.restore()
    }

    /** The logo of an app, or of badry.labs, as a tile with round corners. */
    fun tile(app: AppSlug?, size: Int): Bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).also {
        tile(Canvas(it), app, 0f, 0f, size.toFloat())
    }

    fun tile(canvas: Canvas, app: AppSlug?, x: Float, y: Float, size: Float) {
        canvas.save()
        canvas.clipPath(Path().apply { addRoundRect(RectF(x, y, x + size, y + size), size * CORNER, size * CORNER, Path.Direction.CW) })
        if (app != null) {
            mark(canvas, markOf(app), x, y, size)
        } else {
            canvas.drawColor(BrandInk.toArgb())
            val b = size * 34 / 44
            mark(canvas, BrandB, x + (size - b) / 2, y + (size - b) / 2, b)
        }
        canvas.restore()
    }

    fun paint(color: Int = android.graphics.Color.BLACK) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }

    fun line(color: Int, width: Float) = paint(color).apply {
        style = Paint.Style.STROKE
        strokeWidth = width
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }

    /** Words in Geist, on [lines] lines at most. */
    fun words(resources: Resources, text: String, size: Float, width: Int, strong: Boolean = true, lines: Int = 1, spacing: Float = 0f): StaticLayout {
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG or Paint.LINEAR_TEXT_FLAG).apply {
            typeface = if (strong) semibold(resources) else medium(resources)
            textSize = size
            letterSpacing = spacing
        }
        return StaticLayout.Builder.obtain(text, 0, text.length, paint, width.coerceAtLeast(1))
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .setIncludePad(false)
            .setMaxLines(lines)
            .setEllipsize(TextUtils.TruncateAt.END)
            .build()
    }

    private var fonts: Pair<Typeface, Typeface>? = null
    private fun fonts(resources: Resources) =
        fonts ?: (resources.getFont(R.font.geist_medium) to resources.getFont(R.font.geist_semibold)).also { fonts = it }

    private fun medium(resources: Resources) = fonts(resources).first
    private fun semibold(resources: Resources) = fonts(resources).second

    private const val CORNER = 0.29f
}

/** The widest line, which is less than the room it was given. */
val StaticLayout.inkWidth: Float get() = (0 until lineCount).maxOfOrNull(::getLineWidth) ?: 0f

val StaticLayout.isCut: Boolean get() = (0 until lineCount).any { getEllipsisCount(it) > 0 }

fun StaticLayout.at(canvas: Canvas, x: Float, y: Float) {
    canvas.save()
    canvas.translate(x, y)
    draw(canvas)
    canvas.restore()
}
