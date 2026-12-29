package com.badrylabs.hq.api

/** Why a call to hq gave no answer the app can use. */
sealed class HqException(message: String, cause: Throwable? = null) : Exception(message, cause) {
    /** The server said no, in the one error shape. [message] is Indonesian and may be shown. */
    class Refused(
        val status: Int,
        val code: ErrorCode?,
        message: String,
        val field: String? = null,
        val retryAfterSeconds: Int? = null,
    ) : HqException(message)

    /** No network, or no answer in time. */
    class Unreachable(cause: Throwable) : HqException("unreachable", cause)

    /** An answer that is not what the contract says. */
    class Unreadable(cause: Throwable? = null) : HqException("unreadable answer", cause)
}
