package com.fluffykitteninc.dompetkufluffykitten.notificationsync

import android.content.Intent
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule

class NotificationSyncModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  companion object {
    const val MODULE_NAME = "NotificationSync"
    const val EVENT_NOTIFICATION_RECEIVED = "DompetKuNotificationReceived"

    @Volatile
    private var activeContext: ReactApplicationContext? = null

    fun emitNotificationEvent() {
      val ctx = activeContext ?: return
      if (!ctx.hasActiveReactInstance()) return
      try {
        ctx
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit(EVENT_NOTIFICATION_RECEIVED, null)
      } catch (_: Exception) {
        // Ignore if JS context is tearing down
      }
    }
  }

  override fun getName(): String = MODULE_NAME

  override fun initialize() {
    super.initialize()
    activeContext = reactContext
  }

  override fun invalidate() {
    if (activeContext === reactContext) {
      activeContext = null
    }
    super.invalidate()
  }

  @ReactMethod
  fun isPermissionGranted(promise: Promise) {
    try {
      val flat = Settings.Secure.getString(
        reactContext.contentResolver,
        "enabled_notification_listeners"
      )
      val granted = flat != null && flat.contains(reactContext.packageName)
      promise.resolve(granted)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openNotificationAccessSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SETTINGS_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun setSyncConfig(enabled: Boolean, allowedPackages: ReadableArray, promise: Promise) {
    try {
      val packages = mutableSetOf<String>()
      for (i in 0 until allowedPackages.size()) {
        val pkg = allowedPackages.getString(i)
        if (!pkg.isNullOrBlank()) {
          packages.add(pkg)
        }
      }
      NotificationSyncStorage.setConfig(reactContext, enabled, packages)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("CONFIG_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun getSyncConfig(promise: Promise) {
    try {
      val map = Arguments.createMap()
      map.putBoolean("enabled", NotificationSyncStorage.isEnabled(reactContext))
      val arr = Arguments.createArray()
      for (pkg in NotificationSyncStorage.getAllowedPackages(reactContext)) {
        arr.pushString(pkg)
      }
      map.putArray("allowedPackages", arr)
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("CONFIG_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun drainPendingNotifications(promise: Promise) {
    try {
      val json = NotificationSyncStorage.drainNotifications(reactContext)
      promise.resolve(json)
    } catch (e: Exception) {
      promise.reject("DRAIN_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for React Native NativeEventEmitter
  }

  @ReactMethod
  fun removeListeners(count: Double) {
    // Required for React Native NativeEventEmitter
  }
}
