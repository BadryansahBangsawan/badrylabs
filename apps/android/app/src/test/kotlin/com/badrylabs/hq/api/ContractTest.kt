@file:OptIn(ExperimentalSerializationApi::class, SealedSerializationApi::class)

package com.badrylabs.hq.api

import java.io.File
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SealedSerializationApi
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.descriptors.SerialKind
import kotlinx.serialization.descriptors.StructureKind
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

class ContractTest {
    /**
     * Fields the app reads already although a server may not send them yet. They may be missing in
     * the file, and are optional here even where the file requires them.
     */
    private val newer = setOf(
        "getSettings response.apps", "getSettings response.security", "getSettings response.openAlerts",
        "saveSettings response.apps", "saveSettings response.security", "saveSettings response.openAlerts",
        "getHistory response.thisMonth", "getHistory response.openAlerts",
        "getSite response.openAlerts", "saveSite response.openAlerts",
    )

    private val document = Json.parseToJsonElement(File(System.getProperty("hq.openapi")!!).readText()).jsonObject
    private val schemas = document["components"]!!.jsonObject["schemas"]!!.jsonObject

    private class Operation(val method: String, val path: String, val json: JsonObject)

    private val operations: Map<String, Operation> = document["paths"]!!.jsonObject.flatMap { (path, methods) ->
        methods.jsonObject.map { (method, operation) ->
            operation.jsonObject["operationId"]!!.jsonPrimitive.content to
                Operation(method.uppercase(), path, operation.jsonObject)
        }
    }.toMap()

    @Test
    fun `the app has a call for every operation of the owner, for its next version and its crashes`() {
        val owner = operations.filterValues { operation ->
            operation.json["security"]!!.jsonArray.any { "bearer" in it.jsonObject }
        }.keys
        assertEquals((owner + "getAndroidRelease" + "reportAndroidCrash").sorted(), Endpoints.all.map { it.id }.sorted())
        assertEquals(operations["getAndroidPackage"]!!.path, Endpoints.ANDROID_PACKAGE)
    }

    @Test
    fun `methods, paths, queries and bodies match the contract`() {
        val problems = mutableListOf<String>()
        for (endpoint in Endpoints.all) {
            val operation = operations[endpoint.id]
            if (operation == null) {
                problems += "${endpoint.id}: not in the contract"
                continue
            }
            fun differs(what: String, contract: Any?, app: Any?) {
                if (contract != app) problems += "${endpoint.id} $what: contract $contract, app $app"
            }
            differs("method", operation.method, endpoint.method)
            differs("path", operation.path, endpoint.path)
            val parameters = operation.json["parameters"]?.jsonArray.orEmpty().map { it.jsonObject }
            fun named(place: String) = parameters.filter { it["in"]!!.jsonPrimitive.content == place }
                .map { it["name"]!!.jsonPrimitive.content }.toSet()
            differs("query", named("query"), endpoint.query.toSet())
            differs("path values", named("path"), Regex("""\{(\w+)}""").findAll(endpoint.path).map { it.groupValues[1] }.toSet())

            val body = operation.json["requestBody"]?.content()
            differs("has a body", body != null, endpoint.body != null)
            if (body != null && endpoint.body != null) compare("${endpoint.id} body", body, endpoint.body.descriptor, problems)
            val success = operation.json["responses"]!!.jsonObject.entries.first { it.key.startsWith("2") }.value
            val answer = success.content()
            differs("has an answer", answer != null, endpoint.response.descriptor != Unit.serializer().descriptor)
            if (answer != null) compare("${endpoint.id} response", answer, endpoint.response.descriptor, problems)
        }
        compare("ApiError", schemas["ApiError"]!!.jsonObject, ApiError.serializer().descriptor, problems)
        assertEquals("", problems.joinToString("\n"))
    }

    private fun JsonElement.content() =
        jsonObject["content"]?.jsonObject?.get("application/json")?.jsonObject?.get("schema")?.jsonObject

    private fun compare(at: String, schema: JsonObject, type: SerialDescriptor, problems: MutableList<String>) {
        schema["\$ref"]?.let {
            val name = it.jsonPrimitive.content.substringAfterLast('/')
            return compare(at, schemas[name]!!.jsonObject, type, problems)
        }
        fun differs(what: String, contract: Any?, app: Any?) {
            if (contract != app) problems += "$at $what: contract $contract, app $app"
        }

        // `T | null` is written as `anyOf` or as a list of types.
        val anyOf = schema["anyOf"]?.jsonArray?.map { it.jsonObject }
        val types = (schema["type"] as? JsonArray)?.map { it.jsonPrimitive.content }
        val nullable = anyOf?.any { it.isNull() } == true || types?.contains("null") == true
        differs("nullable", nullable, type.isNullable)
        if (anyOf != null) {
            val others = anyOf.filterNot { it.isNull() }
            // A union of values, such as an app slug or `instagram`, is plain text here.
            if (others.size > 1) return differs("kind", PrimitiveKind.STRING, type.kind)
            return compare(at, others.single(), type.notNull(), problems)
        }

        schema["oneOf"]?.let { return compareUnion(at, it.jsonArray.map(JsonElement::jsonObject), type, problems) }
        schema["enum"]?.let { values ->
            differs("kind", SerialKind.ENUM, type.kind)
            return differs(
                "values",
                values.jsonArray.map { it.jsonPrimitive.content }.toSet(),
                (0 until type.elementsCount).map(type::getElementName).toSet(),
            )
        }

        when (val name = types?.single { it != "null" } ?: schema["type"]!!.jsonPrimitive.content) {
            "object" -> {
                differs("kind", StructureKind.CLASS, type.kind)
                val properties = schema["properties"]!!.jsonObject
                val required = schema["required"]?.jsonArray.orEmpty().map { it.jsonPrimitive.content }.toSet()
                val fields = (0 until type.elementsCount).associateBy(type::getElementName)
                val early = fields.keys.filter { it !in properties && "$at.$it" in newer }.toSet()
                differs("fields", properties.keys.sorted(), (fields.keys - early).sorted())
                for ((field, property) in properties) {
                    val index = fields[field] ?: continue
                    val optional = "$at.$field" in newer || field !in required
                    differs("$field required", !optional, !type.isElementOptional(index))
                    // A field that may be left out is `T? = null` here; it is never sent as null.
                    val element = type.getElementDescriptor(index)
                    compare("$at.$field", property.jsonObject, if (optional) element.notNull() else element, problems)
                }
            }
            "array" -> {
                differs("kind", StructureKind.LIST, type.kind)
                compare("$at[]", schema["items"]!!.jsonObject, type.getElementDescriptor(0), problems)
            }
            "string" -> differs("kind", PrimitiveKind.STRING, type.kind)
            "boolean" -> differs("kind", PrimitiveKind.BOOLEAN, type.kind)
            "number" -> differs("kind", PrimitiveKind.DOUBLE, type.kind)
            "integer" -> differs("is a whole number", true, type.kind == PrimitiveKind.INT || type.kind == PrimitiveKind.LONG)
            else -> problems += "$at: type $name is not understood"
        }
    }

    /** A union told apart by `action`: each variant has one subclass with the same fields. */
    private fun compareUnion(at: String, variants: List<JsonObject>, type: SerialDescriptor, problems: MutableList<String>) {
        val subclasses = type.getElementDescriptor(1)
        val byName = (0 until subclasses.elementsCount).map(subclasses::getElementDescriptor).associateBy { it.serialName }
        val contract = variants.associateBy {
            it["properties"]!!.jsonObject["action"]!!.jsonObject["const"]!!.jsonPrimitive.content
        }
        if (contract.keys != byName.keys) problems += "$at actions: contract ${contract.keys}, app ${byName.keys}"
        for ((action, variant) in contract) {
            val subclass = byName[action] ?: continue
            val properties = JsonObject(variant["properties"]!!.jsonObject - "action")
            val required = JsonArray(variant["required"]!!.jsonArray.filter { it.jsonPrimitive.content != "action" })
            compare("$at($action)", JsonObject(variant + ("properties" to properties) + ("required" to required)), subclass, problems)
        }
    }

    private fun JsonObject.isNull() = this["type"]?.let { it !is JsonArray && it.jsonPrimitive.content == "null" } == true

    /** The descriptor without its `?`, so that the null check is not made twice. */
    private fun SerialDescriptor.notNull(): SerialDescriptor =
        if (!isNullable) this else object : SerialDescriptor by this {
            override val isNullable = false
        }
}
