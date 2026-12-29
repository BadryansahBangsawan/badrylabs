package com.badrylabs.hq.ui

import androidx.core.net.toUri

/** `@badry.labs` or a pasted profile address becomes `badry.labs`. */
fun cleanInstagram(typed: String): String = typed.trim()
    .replace(Regex("""^(https?://)?(www\.)?instagram\.com/""", RegexOption.IGNORE_CASE), "")
    .removePrefix("@")
    .replace(Regex("[/?].*$"), "")

/** `0852-4430` and `+62 852 4430` both become `628524430`. */
fun cleanWhatsapp(typed: String): String = typed.filter { it in '0'..'9' }.replace(Regex("^0+"), "62")

enum class ContactFault { Missing, Wrong }

private fun fault(value: String, allowed: String) = when {
    value.isEmpty() -> ContactFault.Missing
    !Regex(allowed).matches(value) -> ContactFault.Wrong
    else -> null
}

/** The limits of the contract. */
fun faultOfInstagram(value: String) = fault(value, "[A-Za-z0-9._]{1,30}")

fun faultOfWhatsapp(value: String) = fault(value, "[1-9][0-9]{7,14}")

/** What a device calls itself: a program, a system, both or neither. */
data class DeviceName(val app: Boolean, val browser: String?, val system: String?) {
    val isPhone get() = app || system == "iPhone" || system == "Android"

    companion object {
        fun of(userAgent: String): DeviceName {
            fun first(vararg names: Pair<String, String>) = names.find { Regex(it.first) in userAgent }?.second
            return DeviceName(
                app = userAgent.startsWith("badrylabs-hq/"),
                browser = first("Edg" to "Edge", "Firefox|FxiOS" to "Firefox", "Chrome|CriOS" to "Chrome", "Safari" to "Safari"),
                system = first(
                    "iPhone" to "iPhone", "iPad" to "iPad", "Android" to "Android",
                    "Mac OS X" to "Mac", "Windows" to "Windows", "Linux" to "Linux",
                ),
            )
        }
    }
}

/** The key of an `otpauth:` address, for typing it over. */
fun keyOf(totpUri: String): String = totpUri.toUri().getQueryParameter("secret").orEmpty()
