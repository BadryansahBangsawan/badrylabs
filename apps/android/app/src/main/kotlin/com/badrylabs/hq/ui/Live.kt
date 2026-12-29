package com.badrylabs.hq.ui

import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.badrylabs.hq.data.Repository
import com.badrylabs.hq.data.Screen
import com.badrylabs.hq.data.ScreenData
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.scan
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

/** The server looks at the apps this often, so an open screen asks as often. */
const val CHECK_INTERVAL_MS = 5 * 60_000L

/** One screen's answer, kept fresh while somebody looks at it. */
@OptIn(ExperimentalCoroutinesApi::class)
class Live<T>(repository: Repository, screen: Screen<T>) : ViewModel() {
    private val tries = MutableStateFlow(0)

    val state = tries.flatMapLatest {
        merge(
            repository.observe(screen),
            flow {
                delay(CHECK_INTERVAL_MS)
                again()
            },
        )
    }.scan(ScreenData<T>(null, refreshing = true)) { last, next ->
        // Asking again does not make the old answer newer.
        if (next.refreshing) next.copy(error = last.error) else next
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ScreenData(null, refreshing = true))

    fun again() = tries.update { it + 1 }
}

@Composable
fun <T> live(repository: Repository, screen: Screen<T>): Live<T> =
    viewModel(key = screen.key) { Live(repository, screen) }

@Composable
fun <T> Live<T>.now(): ScreenData<T> = state.collectAsStateWithLifecycle().value
