package com.badrylabs.hq.baseline

import androidx.benchmark.macro.junit4.BaselineProfileRule
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import java.util.regex.Pattern
import org.junit.Rule
import org.junit.Test

/** The way the owner takes most: open, read the line, look at an app, the history and the site. */
class ProfileGenerator {
    @get:Rule val rule = BaselineProfileRule()

    @Test
    fun open() = rule.collect(PACKAGE, includeInStartupProfile = true) {
        pressHome()
        startActivityAndWait()
        device.signIn()
        device.wait(Until.hasObject(By.desc(LINE)), 5_000)
    }

    @Test
    fun walk() = rule.collect(PACKAGE) {
        pressHome()
        startActivityAndWait()
        device.signIn()
        device.wait(Until.findObject(By.desc(LINE)), 5_000)?.swipe(Direction.RIGHT, 0.6f)
        device.scroll()
        for (place in listOf("Riwayat|History", "Situs|Site", "Aktivitas|Activity")) {
            device.findObject(By.desc(Pattern.compile(place)))?.click()
            device.waitForIdle()
            device.scroll()
        }
    }
}

val LINE: Pattern = Pattern.compile("Orang aktif per hari|Active people per day")

fun UiDevice.scroll() {
    val x = displayWidth / 2
    swipe(x, displayHeight * 7 / 10, x, displayHeight * 3 / 10, 12)
    waitForIdle()
    swipe(x, displayHeight * 4 / 10, x, displayHeight * 6 / 10, 12)
    waitForIdle()
}
