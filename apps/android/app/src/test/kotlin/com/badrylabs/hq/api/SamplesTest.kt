package com.badrylabs.hq.api

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertTrue
import org.junit.Test

/** `contract-samples.json` is written and checked by a test of `packages/contract`. */
class SamplesTest {
    private val samples = Json.parseToJsonElement(
        javaClass.getResource("/contract-samples.json")!!.readText(),
    ).jsonObject

    @Test
    fun `every sample of an owner call parses`() {
        var parsed = 0
        for (endpoint in Endpoints.all) {
            val variants = samples[endpoint.id]?.jsonObject
            assertTrue("no samples for ${endpoint.id}", !variants.isNullOrEmpty())
            for ((name, sample) in variants!!) {
                val type = if (name == "error") ApiError.serializer() else endpoint.response
                // Strict on purpose: a field the app does not know is a drift.
                runCatching { Json.decodeFromJsonElement(type, sample) }
                    .onFailure { throw AssertionError("${endpoint.id}.$name: ${it.message}", it) }
                parsed++
            }
        }
        assertTrue(parsed > Endpoints.all.size)
    }
}
