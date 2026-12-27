package com.fluffykitteninc.dompetkufluffykitten.notificationsync

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class DompetKuNotificationListener : NotificationListenerService() {

  companion object {
    @Volatile
    var isConnected: Boolean = false
  }

  override fun onListenerConnected() {
    super.onListenerConnected()
    isConnected = true
  }

  override fun onListenerDisconnected() {
    isConnected = false
    super.onListenerDisconnected()
  }

  private fun extractText(notification: Notification): Pair<String, String> {
    val extras = notification.extras ?: return Pair("", "")
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val baseText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()

    if (bigText.isNotEmpty()) {
      return Pair(title, bigText)
    }

    // Fallback for InboxStyle bundled alerts when EXTRA_TEXT lacks currency/digits
    val looksEmptyOrSummary = baseText.isBlank() || (!baseText.contains("Rp", ignoreCase = true) && !baseText.any { it.isDigit() })
    if (looksEmptyOrSummary) {
      val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
      if (lines != null && lines.isNotEmpty()) {
        val joined = lines
          .mapNotNull { it?.toString()?.trim() }
          .filter { it.isNotEmpty() }
          .joinToString(" | ")
        if (joined.isNotEmpty()) {
          return Pair(title, joined)
        }
      }
    }

    return Pair(title, baseText)
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return

    val pkg = sbn.packageName ?: return
    // Ignore OS chrome and our own app in debug capture to avoid noise
    val isSystemNoise = pkg == "android" || pkg == "com.android.systemui" || pkg == applicationContext.packageName
    val allowed = NotificationSyncStorage.getAllowedPackages(applicationContext)
    val isAllowed = allowed.contains(pkg)
    val captureAll = NotificationSyncStorage.isDebugCaptureAll(applicationContext)

    val (title, text) = extractText(sbn.notification)
    val flags = sbn.notification.flags
    val isGroupSummary = (flags and Notification.FLAG_GROUP_SUMMARY) != 0
    val isOngoing = (flags and Notification.FLAG_ONGOING_EVENT) != 0

    if (!isAllowed) {
      if (captureAll && !isSystemNoise && !isOngoing && !isGroupSummary && (title.isNotBlank() || text.isNotBlank())) {
        NotificationSyncStorage.appendDebugLog(
          applicationContext,
          pkg,
          title,
          text,
          sbn.postTime,
          "skipped_package"
        )
      }
      return
    }

    if (!NotificationSyncStorage.isEnabled(applicationContext)) {
      if (!isOngoing) {
        NotificationSyncStorage.appendDebugLog(
          applicationContext,
          pkg,
          title,
          text,
          sbn.postTime,
          "skipped_disabled"
        )
      }
      return
    }

    if (isGroupSummary) {
      NotificationSyncStorage.appendDebugLog(
        applicationContext,
        pkg,
        title,
        text,
        sbn.postTime,
        "skipped_group_summary"
      )
      return
    }

    if (isOngoing) return
    if (title.isBlank() && text.isBlank()) return

    val id = "${pkg}_${sbn.postTime}_${title.hashCode()}_${text.hashCode()}"
    val inserted = NotificationSyncStorage.appendNotification(
      applicationContext,
      id,
      pkg,
      title,
      text,
      sbn.postTime
    )

    NotificationSyncStorage.appendDebugLog(
      applicationContext,
      pkg,
      title,
      text,
      sbn.postTime,
      if (inserted) "captured" else "native_duplicate"
    )

    if (inserted) {
      NotificationSyncModule.emitNotificationEvent()
    }
  }
}
