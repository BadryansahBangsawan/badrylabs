package com.badrylabs.hq.work

import com.badrylabs.hq.api.HqException
import com.badrylabs.hq.auth.SessionStore
import com.badrylabs.hq.data.Repository
import com.badrylabs.hq.data.Screens

/** Renews what the widgets show. */
class RefreshJob(
    private val session: SessionStore,
    private val repository: Repository,
    /** Renews the push address if it could not be told before. */
    private val register: suspend () -> Unit = {},
    /** Looks for a newer version of the app. */
    private val update: suspend () -> Unit = {},
    /** Shows what is stored now, also when nothing came: its age is news too. */
    private val redraw: suspend () -> Unit = {},
) {
    suspend fun run() = try {
        refresh()
    } finally {
        redraw()
    }

    private suspend fun refresh() {
        if (session.token() != null) {
            register()
            update()
        }
        for (screen in listOf(Screens.overview(), Screens.stories(), Screens.alerts)) {
            // Without a session there is nothing to ask; a 401 on one screen ends it for the rest.
            if (session.token() == null) return
            try {
                repository.refresh(screen)
            } catch (_: HqException) {
                // The stored answer stays, and the next run asks again. No retry in between,
                // so the server is not asked more often than the schedule says.
            }
        }
    }
}
