package com.fluffykitteninc.dompetkufluffykitten.notificationsync

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class DompetKuNotificationListener : NotificationListenerService() {

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    if (!NotificationSyncStorage.isEnabled(applicationContext)) return

    val flags = sbn.notification.flags
    if ((flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
    if ((flags and Notification.FLAG_ONGOING_EVENT) != 0) return

    val pkg = sbn.packageName ?: return
    val allowed = NotificationSyncStorage.getAllowedPackages(applicationContext)
    if (!allowed.contains(pkg)) return

    val extras = sbn.notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val text = if (bigText.isNotEmpty()) {
      bigText
    } else {
      extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    }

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

    if (inserted) {
      NotificationSyncModule.emitNotificationEvent()
    }
  }
}
