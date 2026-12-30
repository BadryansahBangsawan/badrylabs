package com.badrylabs.hq.baseline

import android.os.Bundle
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import java.nio.ByteBuffer
import java.util.Locale
import java.util.regex.Pattern
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

const val PACKAGE = "com.badrylabs.hq"
private const val WAIT_MS = 10_000L

private val arguments: Bundle get() = InstrumentationRegistry.getArguments()

private fun argument(name: String) = requireNotNull(arguments.getString("hq.$name")) { "hq.$name is missing, see baseline/build.gradle.kts" }

/** Signs the owner of a local hq in, unless the app is signed in already. */
fun UiDevice.signIn() {
    if (wait(Until.hasObject(By.desc(DOCK)), 3_000)) return
    val fields = wait(Until.findObjects(By.clazz("android.widget.EditText")), WAIT_MS)
    fields[0].text = argument("email")
    fields[1].text = argument("password")
    findObject(By.text(SIGN_IN)).click()
    wait(Until.gone(By.desc(PASSWORD)), WAIT_MS)
    wait(Until.findObject(By.clazz("android.widget.EditText")), WAIT_MS).text = code(argument("secret"), System.currentTimeMillis())
    findObject(By.text(NEXT)).click()
    check(wait(Until.hasObject(By.desc(DOCK)), WAIT_MS)) { "still not signed in" }
}

/** Both languages of the app. */
val DOCK: Pattern = Pattern.compile("Menu utama|Main menu")
private val PASSWORD = Pattern.compile("Kata sandi|Password")
private val SIGN_IN = Pattern.compile("Masuk|Sign in")
private val NEXT = Pattern.compile("Lanjut|Continue")

/** What an authenticator shows for [secret] (RFC 6238). */
private fun code(secret: String, at: Long): String {
    val bits = secret.uppercase(Locale.ROOT).filter { it in ALPHABET }.toList().joinToString("") { ALPHABET.indexOf(it).toString(2).padStart(5, '0') }
    val key = bits.chunked(8).filter { it.length == 8 }.map { it.toInt(2).toByte() }.toByteArray()
    val hash = Mac.getInstance("HmacSHA1").apply { init(SecretKeySpec(key, "HmacSHA1")) }.doFinal(ByteBuffer.allocate(8).putLong(at / 30_000).array())
    val number = ByteBuffer.wrap(hash, hash.last().toInt() and 15, 4).int and Int.MAX_VALUE
    return (number % 1_000_000).toString().padStart(6, '0')
}

private const val ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
