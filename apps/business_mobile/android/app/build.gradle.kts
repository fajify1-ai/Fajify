import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val releaseKeys = Properties().apply {
    val config = rootProject.file("key.properties")
    if (config.isFile) config.inputStream().use { load(it) }
}
val keyFile = releaseKeys.getProperty("storeFile")?.let { rootProject.file(it) }
val validateBusinessSigning = tasks.register("validateBusinessSigning") {
    val complete = listOf("keyAlias", "keyPassword", "storePassword").all {
        !releaseKeys.getProperty(it).isNullOrBlank()
    } && keyFile?.isFile == true
    doLast {
        check(complete) {
            "Configure storeFile, storePassword, keyAlias and keyPassword in android/key.properties before building a release."
        }
    }
}
tasks.matching { it.name == "preReleaseBuild" }.configureEach {
    dependsOn(validateBusinessSigning)
}

android {
    namespace = "dev.faji.faji_business"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures { resValues = true }
    defaultConfig {
        // Client identifiers only. The server service account never belongs in the APK.
        val messaging = mapOf(
            "google_app_id" to System.getenv("FAJI_BUSINESS_FIREBASE_APP_ID"),
            "gcm_defaultSenderId" to System.getenv("FAJI_BUSINESS_FIREBASE_SENDER_ID"),
            "project_id" to System.getenv("FAJI_BUSINESS_FIREBASE_PROJECT_ID"),
            "google_api_key" to System.getenv("FAJI_BUSINESS_FIREBASE_API_KEY")
        )
        if (messaging.values.all { !it.isNullOrBlank() }) {
            messaging.forEach { (name, value) -> resValue("string", name, requireNotNull(value)) }
        }
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "dev.faji.faji_business"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        manifestPlaceholders.putAll(
            mapOf(
                "appAuthRedirectScheme" to "com.faji.business",
                "fajiMapsApiKey" to (System.getenv("FAJI_ANDROID_MAPS_KEY") ?: "")
            )
        )
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        create("release") {
            storeFile = keyFile
            storePassword = releaseKeys.getProperty("storePassword")
            keyAlias = releaseKeys.getProperty("keyAlias")
            keyPassword = releaseKeys.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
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

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:35.3.0"))
    implementation("com.google.firebase:firebase-messaging")
}
