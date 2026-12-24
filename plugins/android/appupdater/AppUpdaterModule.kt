package com.fluffykitteninc.dompetkufluffykitten.appupdater

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

class AppUpdaterModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "AppUpdater"

  @ReactMethod
  fun canInstallPackages(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        promise.resolve(true)
        return
      }
      val allowed = reactApplicationContext.packageManager.canRequestPackageInstalls()
      promise.resolve(allowed)
    } catch (e: Exception) {
      promise.reject("CHECK_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun openUnknownSourcesSettings(promise: Promise) {
    try {
      val ctx = reactApplicationContext
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val intent = Intent(
          Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:${ctx.packageName}")
        ).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        ctx.startActivity(intent)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("OPEN_SETTINGS_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun installApk(filePath: String, promise: Promise) {
    try {
      val ctx = reactApplicationContext
      val cleanPath = filePath.removePrefix("file://")
      val file = File(cleanPath)

      if (!file.exists()) {
        promise.reject("FILE_NOT_FOUND", "APK file not found at $cleanPath")
        return
      }

      val authority = "${ctx.packageName}.apkprovider"
      val uri = FileProvider.getUriForFile(ctx, authority, file)

      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }

      ctx.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("INSTALL_FAILED", e.message, e)
    }
  }
}
