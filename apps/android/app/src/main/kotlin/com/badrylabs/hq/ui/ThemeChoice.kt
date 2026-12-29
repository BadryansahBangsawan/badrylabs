package com.badrylabs.hq.ui

import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Light, dark, or as the phone has it. */
enum class ThemeMode { Auto, Light, Dark }

class ThemeChoice(private val store: SharedPreferences) {
    private val current = MutableStateFlow(ThemeMode.entries.find { it.name == store.getString(KEY, null) } ?: ThemeMode.Auto)
    val mode = current.asStateFlow()

    fun set(mode: ThemeMode) {
        current.value = mode
        store.edit { putString(KEY, mode.name) }
    }

    private companion object {
        const val KEY = "theme"
    }
}
