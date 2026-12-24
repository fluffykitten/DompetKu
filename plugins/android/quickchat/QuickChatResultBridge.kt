package com.fluffykitteninc.dompetkufluffykitten.quickchat

import java.util.concurrent.ConcurrentHashMap

object QuickChatResultBridge {
  private val callbacks = ConcurrentHashMap<String, (Boolean, String) -> Unit>()

  fun register(requestId: String, callback: (Boolean, String) -> Unit) {
    callbacks[requestId] = callback
  }

  fun unregister(requestId: String) {
    callbacks.remove(requestId)
  }

  fun deliver(requestId: String, ok: Boolean, reply: String) {
    val cb = callbacks.remove(requestId)
    cb?.invoke(ok, reply)
  }
}
