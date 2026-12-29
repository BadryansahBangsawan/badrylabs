import com.android.build.api.dsl.ApplicationExtension
import com.google.firebase.crashlytics.buildtools.gradle.CrashlyticsExtension
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
    alias(libs.plugins.baselineprofile)
}

// The upload key of Play, named by `keystore.properties` beside this project or by the environment.
// Without one the release stays unsigned; with half of one the build stops.
val uploadKey: Map<String, String>? = run {
    val file = rootDir.resolve("keystore.properties")
    val written = Properties().apply { if (file.exists()) file.inputStream().use(::load) }
    val names = mapOf(
        "storeFile" to "HQ_KEYSTORE",
        "storePassword" to "HQ_KEYSTORE_PASSWORD",
        "keyAlias" to "HQ_KEY_ALIAS",
        "keyPassword" to "HQ_KEY_PASSWORD",
    )
    val found = names.mapNotNull { (name, variable) ->
        (written.getProperty(name) ?: providers.environmentVariable(variable).orNull)?.ifBlank { null }?.let { name to it }
    }.toMap()
    val missing = names.filterKeys { it !in found }
    require(found.isEmpty() || missing.isEmpty()) { "The upload key is incomplete: ${missing.map { "${it.key} (${it.value})" }} is missing." }
    found.ifEmpty { null }
}

// Push and crash reports need the Firebase file. Without it the app builds and runs, registers no
// device and reports nothing.
if (file("google-services.json").exists()) {
    apply(plugin = libs.plugins.google.services.get().pluginId)
    apply(plugin = libs.plugins.firebase.crashlytics.get().pluginId)
    configure<ApplicationExtension> {
        // Only what goes to the store has crashes to read, so only its mapping leaves this computer.
        buildTypes.configureEach {
            configure<CrashlyticsExtension> { mappingFileUploadEnabled = name == "release" && uploadKey != null }
        }
    }
}

android {
    namespace = "com.badrylabs.hq"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "com.badrylabs.hq"
        minSdk = 29
        targetSdk = 37
        versionCode = providers.gradleProperty("hq.versionCode").get().toInt()
        versionName = providers.gradleProperty("hq.versionName").get()
        manifestPlaceholders["crashReports"] = "false"
        testInstrumentationRunner = "com.badrylabs.hq.HqRunner"
    }

    val upload = uploadKey?.let { key ->
        signingConfigs.create("upload") {
            storeFile = rootDir.resolve(key.getValue("storeFile"))
            storePassword = key.getValue("storePassword")
            keyAlias = key.getValue("keyAlias")
            keyPassword = key.getValue("keyPassword")
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".dev"
            versionNameSuffix = "-dev"
            buildConfigField("String", "HQ_URL", "\"${providers.gradleProperty("hq.debugUrl").get()}\"")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = upload
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            buildConfigField("String", "HQ_URL", "\"${providers.gradleProperty("hq.url").get()}\"")
        }
    }

    // The language can be another one than the phone's, so both come with every install.
    bundle { language { enableSplit = false } }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all {
                it.maxHeapSize = "1g"
                // The drift test reads the contract, so a change to it must run the tests again.
                val contract = rootDir.resolve("../../packages/contract/openapi.json")
                it.inputs.file(contract)
                it.systemProperty("hq.openapi", contract.absolutePath)
            }
        }
    }
}

// The builds that are measured are release builds that may also talk to a local server.
androidComponents {
    onVariants { variant ->
        if (variant.buildType == "release") variant.manifestPlaceholders.put("crashReports", "true")
        if (variant.buildType == "nonMinifiedRelease" || variant.buildType == "benchmarkRelease") {
            variant.sources.manifests.addStaticManifestFile("src/debug/AndroidManifest.xml")
            variant.sources.res?.addStaticSourceDirectory("src/debug/res")
        }
    }
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.material3)
    implementation(libs.activity.compose)
    implementation(libs.core.ktx)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.lifecycle.viewmodel.navigation3)
    implementation(libs.navigation3.runtime)
    implementation(libs.navigation3.ui)
    implementation(libs.adaptive.navigation3)
    implementation(libs.core.splashscreen)
    implementation(libs.profileinstaller)
    implementation(libs.room.runtime)
    ksp(libs.room.compiler)
    implementation(libs.work.runtime)
    implementation(libs.ktor.client.core)
    implementation(libs.ktor.client.okhttp)
    implementation(libs.serialization.json)
    implementation(libs.coroutines.android)
    implementation(libs.coroutines.play.services)
    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.messaging)
    implementation(libs.firebase.crashlytics)
    // Google's libraries still ask for a fragment version that breaks activity results.
    constraints { implementation(libs.fragment) }
    implementation(libs.play.app.update)
    implementation(libs.glance.appwidget)
    baselineProfile(project(":baseline"))

    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.test.core)
    testImplementation(libs.coroutines.test)
    testImplementation(libs.ktor.client.mock)
    testImplementation(libs.work.testing)

    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.androidx.test.junit)
    androidTestImplementation(libs.ktor.client.mock)
}

baselineProfile {
    // Written by hand with `:app:generateReleaseBaselineProfile`: it needs a phone and a server.
    automaticGenerationDuringBuild = false
}
