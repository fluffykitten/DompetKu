package com.fluffykitteninc.dompetkufluffykitten.quickchat

import android.content.Intent
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class QuickChatModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "QuickChat"

  @ReactMethod
  fun openQuickChat(promise: Promise) {
    try {
      val ctx = reactApplicationContext
      val intent = Intent(ctx, QuickChatActivity::class.java).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
      }
      ctx.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("OPEN_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun deliverResult(requestId: String, ok: Boolean, reply: String) {
    QuickChatResultBridge.deliver(requestId, ok, reply)
  }
}
