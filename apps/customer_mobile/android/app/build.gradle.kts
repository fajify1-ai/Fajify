import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import java.net.URI
import java.util.Base64

plugins {
    id("com.android.application")

    // The Flutter Gradle Plugin must be applied after the Android plugin.
    id("dev.flutter.flutter-gradle-plugin")
}

val uploadStoreFile = providers.gradleProperty("FAJIFY_UPLOAD_STORE_FILE")
    .orElse(providers.environmentVariable("FAJIFY_UPLOAD_STORE_FILE"))
val uploadStorePassword = providers.gradleProperty("FAJIFY_UPLOAD_STORE_PASSWORD")
    .orElse(providers.environmentVariable("FAJIFY_UPLOAD_STORE_PASSWORD"))
val uploadKeyAlias = providers.gradleProperty("FAJIFY_UPLOAD_KEY_ALIAS")
    .orElse(providers.environmentVariable("FAJIFY_UPLOAD_KEY_ALIAS"))
val uploadKeyPassword = providers.gradleProperty("FAJIFY_UPLOAD_KEY_PASSWORD")
    .orElse(providers.environmentVariable("FAJIFY_UPLOAD_KEY_PASSWORD"))

android {
    namespace = "com.faji.app"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "com.faji.app"
        manifestPlaceholders["fajiMapsApiKey"] = System.getenv("FAJI_ANDROID_MAPS_KEY") ?: ""
        // Published Phase 1 mobile callback; issuer/client activation is separate.

        minSdk = maxOf(flutter.minSdkVersion, 23)
        targetSdk = flutter.targetSdkVersion

        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        create("production") {
            if (uploadStoreFile.isPresent) storeFile = file(uploadStoreFile.get())
            if (uploadStorePassword.isPresent) storePassword = uploadStorePassword.get()
            if (uploadKeyAlias.isPresent) keyAlias = uploadKeyAlias.get()
            if (uploadKeyPassword.isPresent) keyPassword = uploadKeyPassword.get()
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("production")
        }
    }
}

fun decodeFlutterDartDefines(encoded: String?): Map<String, List<String>> {
    require(!encoded.isNullOrBlank()) {
        "Production release requires Flutter -Pdart-defines; API_BASE_URL and APP_ENV are missing."
    }

    val decoded = encoded.split(',').mapIndexed { index, item ->
        require(item.isNotBlank()) { "Malformed Flutter dart-defines: empty encoded entry at index $index." }
        val bytes = try {
            Base64.getDecoder().decode(item)
        } catch (_: IllegalArgumentException) {
            throw IllegalArgumentException("Malformed Flutter dart-defines: entry $index is not valid base64.")
        }
        val define = try {
            Charsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(bytes))
                .toString()
        } catch (_: Exception) {
            throw IllegalArgumentException("Malformed Flutter dart-defines: entry $index is not valid UTF-8.")
        }
        val separator = define.indexOf('=')
        require(separator > 0) { "Malformed Flutter dart-define at entry $index: expected KEY=value." }
        val key = define.substring(0, separator)
        require(key.matches(Regex("[A-Za-z_][A-Za-z0-9_]*"))) {
            "Malformed Flutter dart-define at entry $index: invalid key."
        }
        key to define.substring(separator + 1)
    }

    return decoded.groupBy({ it.first }, { it.second })
}

fun validateProductionDartDefines(encoded: String?) {
    val defines = decodeFlutterDartDefines(encoded)

    fun oneValue(key: String, required: Boolean = false): String? {
        val values = defines[key].orEmpty()
        require(values.size <= 1) { "Production release rejects duplicate or ambiguous $key Dart defines." }
        if (required) require(values.size == 1) { "Production release requires exactly one $key Dart define." }
        return values.singleOrNull()
    }

    require(oneValue("API_BASE_URL", required = true) == "https://api.fajify.com") {
        "Production release requires API_BASE_URL=https://api.fajify.com exactly."
    }
    require(oneValue("APP_ENV", required = true) == "production") {
        "Production release requires APP_ENV=production; development defaults are not allowed."
    }

    val booleanSecurityFlags = listOf(
        "FAJIFY_DISCOVERY_DEMO",
        "USE_MOCK_SERVICES",
        "FAJI_DEFERRED_AUTH_FEATURES_ENABLED",
    )
    for (flag in booleanSecurityFlags) {
        val value = oneValue(flag)
        require(value == null || value == "false") {
            "Production release rejects $flag=$value; only an absent or explicit false value is allowed."
        }
    }

    val recoveryUrl = oneValue("FAJI_RECOVERY_URL")
    if (recoveryUrl != null) {
        val uri = try {
            URI(recoveryUrl)
        } catch (_: Exception) {
            throw IllegalArgumentException("Production release rejects malformed FAJI_RECOVERY_URL.")
        }
        require(uri.scheme.equals("https", ignoreCase = true) &&
            !uri.host.isNullOrBlank() && uri.userInfo == null &&
            uri.host.lowercase() !in setOf("localhost", "127.0.0.1", "::1")
        ) { "Production release requires FAJI_RECOVERY_URL to be an HTTPS URL without credentials or a localhost host." }
    }
}

fun validateProductionSigningConfig(
    storePath: String?,
    storePassword: String?,
    keyAlias: String?,
    keyPassword: String?,
) {
    val required = mapOf(
        "FAJIFY_UPLOAD_STORE_FILE" to storePath,
        "FAJIFY_UPLOAD_STORE_PASSWORD" to storePassword,
        "FAJIFY_UPLOAD_KEY_ALIAS" to keyAlias,
        "FAJIFY_UPLOAD_KEY_PASSWORD" to keyPassword,
    )
    val missing = required.filterValues { it.isNullOrBlank() }.keys
    require(missing.isEmpty()) {
        "Production signing is not configured. Set these environment variables or Gradle user properties: ${missing.joinToString()}."
    }
    require(file(storePath!!).isFile) {
        "FAJIFY_UPLOAD_STORE_FILE does not name an existing keystore file."
    }
}

fun validateProductionSigning() {
    validateProductionSigningConfig(
        uploadStoreFile.orNull,
        uploadStorePassword.orNull,
        uploadKeyAlias.orNull,
        uploadKeyPassword.orNull,
    )
}

val releaseValidation = tasks.register("validateProductionRelease") {
    group = "verification"
    description = "Validates actual Flutter Dart defines and signing before any release-variant task."
    doLast {
        validateProductionDartDefines(providers.gradleProperty("dart-defines").orNull)
        validateProductionSigning()
    }
}

// Exercises the same parser and policy function used by production builds. No real
// signing credentials or Android artifact tasks are needed for these checks.
tasks.register("checkCustomerReleaseDefineValidation") {
    group = "verification"
    description = "Runs repeatable positive and negative tests for customer release Dart defines."
    doLast {
        fun encode(vararg defines: String): String = defines.joinToString(",") {
            Base64.getEncoder().encodeToString(it.toByteArray(Charsets.UTF_8))
        }
        fun expectAccepted(label: String, value: String) {
            try {
                validateProductionDartDefines(value)
            } catch (error: Exception) {
                throw IllegalStateException("Expected $label to pass, but validation rejected it: ${error.message}")
            }
        }
        fun expectRejected(label: String, value: String?) {
            try {
                validateProductionDartDefines(value)
                error("Expected $label to be rejected by production define validation.")
            } catch (_: IllegalArgumentException) {
                // Expected validation rejection.
            }
        }

        val production = encode(
            "API_BASE_URL=https://api.fajify.com",
            "APP_ENV=production",
            "FAJIFY_DISCOVERY_DEMO=false",
            "USE_MOCK_SERVICES=false",
            "FAJI_DEFERRED_AUTH_FEATURES_ENABLED=false",
            "FLUTTER_VERSION=3.x",
        )
        expectAccepted("correct production defines", production)
        expectAccepted("production defines without optional false flags", encode(
            "API_BASE_URL=https://api.fajify.com", "APP_ENV=production",
        ))

        val invalid = linkedMapOf(
            "missing defines" to null,
            "empty API origin" to encode("API_BASE_URL=", "APP_ENV=production"),
            "HTTP API origin" to encode("API_BASE_URL=http://api.fajify.com", "APP_ENV=production"),
            "localhost API origin" to encode("API_BASE_URL=http://localhost:8080", "APP_ENV=production"),
            "unapproved API origin" to encode("API_BASE_URL=https://staging.fajify.com", "APP_ENV=production"),
            "missing APP_ENV" to encode("API_BASE_URL=https://api.fajify.com"),
            "development APP_ENV" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=development"),
            "duplicate API origin" to encode("API_BASE_URL=https://api.fajify.com", "API_BASE_URL=https://other.example", "APP_ENV=production"),
            "duplicate APP_ENV" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=production", "APP_ENV=development"),
            "demo mode" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=production", "FAJIFY_DISCOVERY_DEMO=true"),
            "mock services" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=production", "USE_MOCK_SERVICES=true"),
            "duplicate mock-service flag" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=production", "USE_MOCK_SERVICES=false", "USE_MOCK_SERVICES=true"),
            "deferred development feature" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=production", "FAJI_DEFERRED_AUTH_FEATURES_ENABLED=true"),
            "insecure recovery URL" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=production", "FAJI_RECOVERY_URL=http://localhost/reset"),
            "duplicate recovery URL" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=production", "FAJI_RECOVERY_URL=https://fajify.com/reset", "FAJI_RECOVERY_URL=https://other.example/reset"),
            "duplicate demo flag" to encode("API_BASE_URL=https://api.fajify.com", "APP_ENV=production", "FAJIFY_DISCOVERY_DEMO=false", "FAJIFY_DISCOVERY_DEMO=true"),
            "malformed base64" to "not-base64!",
            "malformed UTF-8" to Base64.getEncoder().encodeToString(byteArrayOf(0xC3.toByte())),
            "malformed define" to Base64.getEncoder().encodeToString("API_BASE_URL".toByteArray(Charsets.UTF_8)),
        )
        invalid.forEach { (label, value) -> expectRejected(label, value) }
        fun expectSigningRejected(label: String, vararg values: String?) {
            try {
                validateProductionSigningConfig(values[0], values[1], values[2], values[3])
                throw IllegalStateException("Expected $label to be rejected by production signing validation.")
            } catch (_: IllegalArgumentException) {
                // Expected signing validation rejection.
            }
        }
        expectSigningRejected("missing signing credentials", null, null, null, null)
        expectSigningRejected(
            "missing keystore file",
            "${layout.buildDirectory.get().asFile.absolutePath}/missing-upload-key-for-validation.jks",
            "placeholder-store-password",
            "placeholder-key-alias",
            "placeholder-key-password",
        )
        logger.lifecycle("Customer release validation passed ${invalid.size + 4} positive/negative cases.")
    }
}

androidComponents {
    onVariants(selector().withBuildType("release")) { variant ->
        // The public Variant API supplies the exact selected build variant. Every
        // task carrying that variant name (compile, Flutter assets, package, sign,
        // assemble or bundle) depends on the gate, including direct task invocations.
        tasks.configureEach {
            if (name != "checkCustomerReleaseDefineValidation" &&
                name != releaseValidation.name &&
                name.contains(variant.name, ignoreCase = true)
            ) {
                dependsOn(releaseValidation)
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
