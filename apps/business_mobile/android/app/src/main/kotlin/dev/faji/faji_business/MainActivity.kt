package dev.faji.faji_business

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.util.UUID

private const val CHANNEL = "merchant_updates"
private const val ALERT = 301
private const val TEST_ALERT = 302
private const val REQUEST = 841
private fun Context.settings() = getSharedPreferences(CHANNEL, Context.MODE_PRIVATE)
private fun Context.notifications() = getSystemService(NotificationManager::class.java)

private val clientFields = listOf("appId", "projectId", "senderId", "apiKey")

// Restore the public Android configuration even when FCM starts a cold process.
private fun Context.initializeMessaging(config: Map<String, String>): Boolean {
    if (clientFields.any { config[it].isNullOrBlank() }) return false
    return runCatching {
        val options = FirebaseOptions.Builder()
            .setApplicationId(config.getValue("appId"))
            .setProjectId(config.getValue("projectId"))
            .setGcmSenderId(config.getValue("senderId"))
            .setApiKey(config.getValue("apiKey"))
            .build()
        val app = FirebaseApp.getApps(this).firstOrNull { it.name == FirebaseApp.DEFAULT_APP_NAME }
            ?: FirebaseApp.initializeApp(applicationContext, options)
        app.options.applicationId == options.applicationId &&
            app.options.projectId == options.projectId &&
            app.options.gcmSenderId == options.gcmSenderId
    }.getOrDefault(false)
}

class BusinessApplication : android.app.Application() {
    override fun onCreate() {
        super.onCreate()
        val prefs = settings()
        if (prefs.contains("installation")) {
            initializeMessaging(clientFields.associateWith { prefs.getString(it, null).orEmpty() })
        }
    }
}

class MainActivity : FlutterActivity() {
    private var waiting: MethodChannel.Result? = null

    override fun configureFlutterEngine(engine: FlutterEngine) {
        super.configureFlutterEngine(engine)
        MethodChannel(engine.dartExecutor.binaryMessenger, "fajify/branch_clock")
            .setMethodCallHandler { call, result ->
                val zone = call.arguments as? String
                if (call.method != "offset" || zone == null || zone !in java.util.TimeZone.getAvailableIDs()) {
                    result.success(null)
                } else {
                    result.success(java.util.TimeZone.getTimeZone(zone).getOffset(System.currentTimeMillis()))
                }
            }
        MethodChannel(engine.dartExecutor.binaryMessenger, "fajify/business_push")
            .setMethodCallHandler { call, result ->
                val prefs = settings()
                when (call.method) {
                    "configure" -> {
                        val config = clientFields.associateWith { call.argument<String>(it).orEmpty() }
                        val ok = initializeMessaging(config)
                        if (ok) {
                            val editor = prefs.edit()
                            config.forEach { (key, value) -> editor.putString(key, value) }
                            editor.apply()
                        }
                        result.success(ok)
                    }
                    "available" -> result.success(FirebaseApp.getApps(this).isNotEmpty())
                    "current" -> result.success(prefs.getString("installation", null))
                    "refresh" -> token(result)
                    "enable" -> {
                        if (waiting != null) {
                            result.error("busy", null, null)
                        } else if (Build.VERSION.SDK_INT >= 33 &&
                            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                            waiting = result
                            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST)
                        } else token(result)
                    }
                    "commit" -> {
                        val id = call.argument<String>("installation")
                        if (id == null) result.error("missing", null, null)
                        else {
                            prefs.edit().putString("installation", id).apply()
                            FirebaseMessaging.getInstance().isAutoInitEnabled = true
                            result.success(true)
                        }
                    }
                    "disable" -> {
                        val prior = prefs.getString("installation", null)
                        prefs.edit().remove("installation").apply()
                        notifications().cancel(ALERT)
                        notifications().cancel(TEST_ALERT)
                        if (FirebaseApp.getApps(this).isNotEmpty()) {
                            FirebaseMessaging.getInstance().isAutoInitEnabled = false
                        }
                        result.success(prior)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    private fun token(result: MethodChannel.Result) {
        if (FirebaseApp.getApps(this).isEmpty() ||
            (Build.VERSION.SDK_INT >= 24 && !notifications().areNotificationsEnabled())) {
            result.error("unavailable", null, null)
            return
        }
        if (Build.VERSION.SDK_INT >= 26) {
            notifications().createNotificationChannel(
                NotificationChannel(CHANNEL, "Business updates", NotificationManager.IMPORTANCE_DEFAULT)
            )
            if (notifications().getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE) {
                result.error("disabled", null, null)
                return
            }
        }
        val id = settings().getString("installation", null) ?: UUID.randomUUID().toString()
        FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
            if (task.isSuccessful) result.success(mapOf("token" to task.result, "installation" to id))
            else result.error("token", null, null)
        }
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, grants: IntArray) {
        super.onRequestPermissionsResult(code, permissions, grants)
        if (code != REQUEST) return
        val result = waiting ?: return
        waiting = null
        if (grants.firstOrNull() == PackageManager.PERMISSION_GRANTED) token(result)
        else result.error("denied", null, null)
    }
}

class MerchantMessaging : FirebaseMessagingService() {
    @Suppress("DEPRECATION")
    override fun onMessageReceived(message: RemoteMessage) {
        val id = settings().getString("installation", null) ?: return
        val kind = message.data["kind"]
        if (message.data["installation"] != id ||
            (kind != "merchant_inbox" && kind != "merchant_push_test")) return
        val isTest = kind == "merchant_push_test"
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val open = PendingIntent.getActivity(this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL)
            else Notification.Builder(this)
        notifications().notify(if (isTest) TEST_ALERT else ALERT, builder.setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Fajify Business").setContentText(if (isTest) "Test push from Fajify Admin." else "You have new business notifications.")
            .setContentIntent(open).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build())
    }
}
