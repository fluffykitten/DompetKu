package com.fluffykitteninc.dompetkufluffykitten.quickchat

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

class QuickChatHeadlessService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val extras = intent?.extras ?: return null
    return HeadlessJsTaskConfig(
      "DompetKuQuickChatTask",
      Arguments.fromBundle(extras),
      15_000L,
      true
    )
  }
}
