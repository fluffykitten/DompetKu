package com.fluffykitteninc.dompetkufluffykitten.notificationsync

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

object NotificationSyncStorage {
  private const val PREFS_NAME = "dompetku_notif_sync_prefs"
  private const val KEY_ENABLED = "sync_enabled"
  private const val KEY_ALLOWED_PACKAGES = "allowed_packages"
  private const val KEY_PENDING_RAW = "pending_raw_notifications"
  private const val KEY_DEBUG_CAPTURE_ALL = "debug_capture_all"
  private const val KEY_DEBUG_LOGS = "debug_logs"
  private const val MAX_ITEMS = 200
  private const val MAX_DEBUG_LOGS = 30
  private const val DEDUP_WINDOW_MS = 5_000L

  private fun prefs(context: Context): SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun isEnabled(context: Context): Boolean = synchronized(this) {
    prefs(context).getBoolean(KEY_ENABLED, false)
  }

  fun getAllowedPackages(context: Context): Set<String> = synchronized(this) {
    prefs(context).getStringSet(KEY_ALLOWED_PACKAGES, emptySet())?.toSet() ?: emptySet()
  }

  fun setConfig(context: Context, enabled: Boolean, packages: Set<String>) = synchronized(this) {
    prefs(context).edit()
      .putBoolean(KEY_ENABLED, enabled)
      .putStringSet(KEY_ALLOWED_PACKAGES, packages.toSet())
      .apply()
  }

  fun isDebugCaptureAll(context: Context): Boolean = synchronized(this) {
    prefs(context).getBoolean(KEY_DEBUG_CAPTURE_ALL, false)
  }

  fun setDebugCaptureAll(context: Context, enabled: Boolean) = synchronized(this) {
    prefs(context).edit().putBoolean(KEY_DEBUG_CAPTURE_ALL, enabled).apply()
  }

  fun appendNotification(
    context: Context,
    id: String,
    packageName: String,
    title: String,
    text: String,
    timestamp: Long
  ): Boolean = synchronized(this) {
    val p = prefs(context)
    val rawString = p.getString(KEY_PENDING_RAW, "[]") ?: "[]"
    val array = try {
      JSONArray(rawString)
    } catch (_: Exception) {
      JSONArray()
    }

    for (i in 0 until array.length()) {
      val existing = array.optJSONObject(i) ?: continue
      if (existing.optString("id") == id) {
        return false
      }
      val sameContent =
        existing.optString("packageName") == packageName &&
        existing.optString("title") == title &&
        existing.optString("text") == text
      if (sameContent) {
        val prevTs = existing.optLong("timestamp", 0L)
        if (kotlin.math.abs(timestamp - prevTs) <= DEDUP_WINDOW_MS) {
          return false
        }
      }
    }

    val entry = JSONObject().apply {
      put("id", id)
      put("packageName", packageName)
      put("title", title)
      put("text", text)
      put("timestamp", timestamp)
    }
    array.put(entry)

    val trimmed = if (array.length() > MAX_ITEMS) {
      JSONArray().also { out ->
        val start = array.length() - MAX_ITEMS
        for (i in start until array.length()) {
          out.put(array.opt(i))
        }
      }
    } else {
      array
    }

    p.edit().putString(KEY_PENDING_RAW, trimmed.toString()).apply()
    true
  }

  fun peekNotifications(context: Context): String = synchronized(this) {
    prefs(context).getString(KEY_PENDING_RAW, "[]") ?: "[]"
  }

  fun acknowledgeNotifications(context: Context, ids: Set<String>): Int = synchronized(this) {
    if (ids.isEmpty()) return 0
    val p = prefs(context)
    val rawString = p.getString(KEY_PENDING_RAW, "[]") ?: "[]"
    val array = try {
      JSONArray(rawString)
    } catch (_: Exception) {
      return 0
    }

    val remaining = JSONArray()
    var removed = 0
    for (i in 0 until array.length()) {
      val obj = array.optJSONObject(i) ?: continue
      if (ids.contains(obj.optString("id"))) {
        removed += 1
      } else {
        remaining.put(obj)
      }
    }

    if (removed > 0) {
      p.edit().putString(KEY_PENDING_RAW, remaining.toString()).apply()
    }
    removed
  }

  fun drainNotifications(context: Context): String = synchronized(this) {
    val p = prefs(context)
    val rawString = p.getString(KEY_PENDING_RAW, "[]") ?: "[]"
    p.edit().putString(KEY_PENDING_RAW, "[]").apply()
    rawString
  }

  fun appendDebugLog(
    context: Context,
    packageName: String,
    title: String,
    text: String,
    timestamp: Long,
    stage: String
  ) = synchronized(this) {
    val p = prefs(context)
    val rawString = p.getString(KEY_DEBUG_LOGS, "[]") ?: "[]"
    val array = try {
      JSONArray(rawString)
    } catch (_: Exception) {
      JSONArray()
    }

    val entry = JSONObject().apply {
      put("id", "nat_${timestamp}_${packageName.hashCode()}_${stage.hashCode()}")
      put("source", "native")
      put("packageName", packageName)
      put("title", title.take(80))
      put("text", text.take(140))
      put("timestamp", timestamp)
      put("outcome", stage)
    }
    array.put(entry)

    val trimmed = if (array.length() > MAX_DEBUG_LOGS) {
      JSONArray().also { out ->
        val start = array.length() - MAX_DEBUG_LOGS
        for (i in start until array.length()) {
          out.put(array.opt(i))
        }
      }
    } else {
      array
    }

    p.edit().putString(KEY_DEBUG_LOGS, trimmed.toString()).apply()
  }

  fun getDebugLogs(context: Context): String = synchronized(this) {
    prefs(context).getString(KEY_DEBUG_LOGS, "[]") ?: "[]"
  }

  fun clearDebugLogs(context: Context) = synchronized(this) {
    prefs(context).edit().putString(KEY_DEBUG_LOGS, "[]").apply()
  }
}
