package com.badrylabs.hq.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.badrylabs.hq.api.AppSlug

/** The products' own marks and that of the brand, from design/dasbor.fig. */
private object Marks {
    val CatatKerja = mark(52f) {
        fill(0xFFFFFFFF, "M0 0h52v52H0z")
        line(0xFF2563EB, "M29.87 17.87C25.57 14.27 19.2 14.64 15.35 18.73C11.5 22.81 11.5 29.19 15.35 33.27C19.2 37.36 25.57 37.73 29.87 34.13")
        line(0xFF2563EB, "M21.88 25.41L26 29.53L39.55 15.99")
        line(0xFF0F172A, "M34.54 29.53L38.66 36.68")
    }

    val CatatSaldo = mark(52f) {
        fill(0xFF17140F, "M0 0h52v52H0z")
        fill(0xFFEFC27E, "M4.26 28.95L17.9 28.95C28.06 28.95 25.62 35.85 35.78 35.85L45.6 35.85C49.83 27.43 48.21 17.24 41.57 10.55C34.93 3.86 24.75 2.16 16.3 6.33C7.84 10.5 3 19.6 4.26 28.95Z")
        fill(0xFFF5EFE4, "M4.9 31.99L16.22 31.99C26.38 31.99 23.94 38.9 34.1 38.9L43.75 38.9C38.81 45.69 30.43 49.07 22.16 47.6C13.89 46.13 7.19 40.07 4.9 31.99Z")
        fill(0xFF17140F, "M17.47 19.91a3.05 4.27 0 1 0 6.1 0a3.05 4.27 0 1 0 -6.1 0Z")
        fill(0xFF17140F, "M28.43 19.91a3.05 4.27 0 1 0 6.1 0a3.05 4.27 0 1 0 -6.1 0Z")
    }

    /** Its cut for small sizes, from its own logo files. */
    val CatatBerkas = mark(256f) {
        fill(0xFF161617, "M0 0h256v256H0z")
        fill(0xFFF5F5F7, "M48 58A32 32 0 0 1 80 26H176A32 32 0 0 1 208 58V136H186C138 136 150 102 102 102H48ZM87 66A15 20 0 0 0 117 66A15 20 0 0 0 87 66ZM139 66A15 20 0 0 0 169 66A15 20 0 0 0 139 66Z")
        fill(0xFF0071E3, "M28 150A26 26 0 0 1 54 124H90C138 124 126 158 174 158H202A26 26 0 0 1 228 184V198A32 32 0 0 1 196 230H60A32 32 0 0 1 28 198Z")
    }

    val Pairdraw = mark(52f) {
        fill(0xFFFF5B2E, "M0 0h52v52H0z")
        fill(0xFFFFFFFF, "M10.19 30.96L21.35 30.96L21.35 42.12L10.19 42.12L10.19 30.96ZM13.91 34.68L13.91 38.4L17.63 38.4L17.63 34.68L13.91 34.68Z")
        fill(0xFFFFFFFF, "M13.91 30.96C13.91 26.52 15.67 22.26 18.81 19.12C21.95 15.98 26.21 14.22 30.65 14.22L30.65 17.94C23.46 17.94 17.63 23.77 17.63 30.96L13.91 30.96Z")
        fill(0xFFFFFFFF, "M29.41 16.08a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0 -12.4 0Z")
    }

    val Awet = mark(52f) {
        fill(0xFF141512, "M0 0h52v52H0z")
        fill(0xFFFFFFFF, "M12.35 15.48C13.29 15.48 14.06 16.24 14.06 17.18L14.06 27.71C14.06 30.53 16.35 32.83 19.18 32.83C22 32.83 24.29 30.53 24.29 27.71L24.29 17.18C24.29 16.24 25.06 15.48 26 15.48C26.94 15.48 27.71 16.24 27.71 17.18L27.71 27.71C27.71 30.53 30 32.82 32.83 32.82C35.65 32.82 37.94 30.53 37.94 27.71L37.94 17.18C37.94 16.24 38.71 15.48 39.65 15.48C40.59 15.48 41.36 16.24 41.36 17.18L41.36 27.71C41.36 30.04 40.43 32.29 38.77 33.94C37.12 35.59 34.88 36.52 32.54 36.52L19.46 36.52C17.12 36.52 14.88 35.59 13.23 33.94C11.57 32.29 10.64 30.04 10.64 27.71L10.64 17.18C10.64 16.73 10.82 16.3 11.14 15.98C11.46 15.66 11.9 15.48 12.35 15.48Z")
        fill(0xFF9ADFE2, "M13.91 22.87L24.44 22.87L24.44 27.71C24.44 30.61 22.08 32.97 19.18 32.97C16.27 32.97 13.91 30.61 13.91 27.71L13.91 22.87Z")
        fill(0xFFFF5A1F, "M27.72 27.71a5.11 5.11 0 1 0 10.22 0a5.11 5.11 0 1 0 -10.22 0Z")
    }

    /** The B of badry.labs, without its circle. */
    val B = mark(34f) {
        fill(0xFFF4F4F5, "M6.64 5.05L19.66 5.05C22.74 5.05 25.23 7.54 25.23 10.63C25.23 13.71 22.74 16.2 19.66 16.2L14.08 16.2L14.08 17.27L21.78 17.27C24.86 17.27 27.36 19.76 27.36 22.84C27.36 25.92 24.86 28.42 21.78 28.42L6.64 28.42L6.64 5.05ZM19.66 7.44C17.9 7.44 16.47 8.86 16.47 10.63C16.47 12.39 17.9 13.81 19.66 13.81C21.42 13.81 22.84 12.39 22.84 10.63C22.84 8.86 21.42 7.44 19.66 7.44ZM21.78 19.66C20.02 19.66 18.59 21.08 18.59 22.84C18.59 24.6 20.02 26.03 21.78 26.03C23.54 26.03 24.97 24.6 24.97 22.84C24.97 21.08 23.54 19.66 21.78 19.66Z")
        fill(0xFFFF5A1F, "M16.47 10.63a3.19 3.19 0 1 0 6.38 0a3.19 3.19 0 1 0 -6.38 0Z")
        fill(0xFFFF5A1F, "M18.59 22.84a3.19 3.19 0 1 0 6.38 0a3.19 3.19 0 1 0 -6.38 0Z")
    }

    private fun mark(size: Float, draw: ImageVector.Builder.() -> Unit) =
        ImageVector.Builder(defaultWidth = size.dp, defaultHeight = size.dp, viewportWidth = size, viewportHeight = size)
            .apply(draw).build()

    private fun ImageVector.Builder.fill(color: Long, path: String) =
        addPath(addPathNodes(path), PathFillType.EvenOdd, fill = SolidColor(Color(color)))

    private fun ImageVector.Builder.line(color: Long, path: String) = addPath(
        addPathNodes(path),
        stroke = SolidColor(Color(color)),
        strokeLineWidth = 4.71f,
        strokeLineCap = StrokeCap.Round,
        strokeLineJoin = StrokeJoin.Round,
    )
}

val AppSlug.title
    get() = when (this) {
        AppSlug.catatkerja -> "CatatKerja"
        AppSlug.catatsaldo -> "CatatSaldo"
        AppSlug.catatberkas -> "CatatBerkas"
        AppSlug.pairdraw -> "Pairdraw"
        AppSlug.awet -> "Awet"
    }

/** Always beside the name of the app, or in something that has it as its own name. */
@Composable
fun AppLogo(app: AppSlug, size: Dp, radius: Dp, modifier: Modifier = Modifier) =
    Image(markOf(app), null, modifier.size(size).clip(RoundedCornerShape(radius)))

fun markOf(app: AppSlug): ImageVector = when (app) {
    AppSlug.catatkerja -> Marks.CatatKerja
    AppSlug.catatsaldo -> Marks.CatatSaldo
    AppSlug.catatberkas -> Marks.CatatBerkas
    AppSlug.pairdraw -> Marks.Pairdraw
    AppSlug.awet -> Marks.Awet
}

val BrandInk = Color(0xFF0A0A0B)
val BrandB: ImageVector get() = Marks.B

/** The B on its own ink: a circle in the bar, a tile where the app opens. */
@Composable
fun BrandMark(size: Dp, modifier: Modifier = Modifier, tile: Boolean = false) = Box(
    modifier.size(size).clip(if (tile) RoundedCornerShape(size * 0.3f) else CircleShape).background(BrandInk),
    Alignment.Center,
) { Image(Marks.B, null, Modifier.size(size * 34 / 44)) }
