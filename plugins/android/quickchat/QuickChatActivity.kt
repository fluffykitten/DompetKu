package com.fluffykitteninc.dompetkufluffykitten.quickchat

import android.app.Activity
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import com.facebook.react.HeadlessJsTaskService
import java.util.UUID

class QuickChatActivity : Activity() {
  private val handler = Handler(Looper.getMainLooper())
  private var activeRequestId: String? = null
  private var replyView: TextView? = null
  private var inputView: EditText? = null
  private var sendBtn: TextView? = null
  private var isDark: Boolean = false

  private fun dp(value: Int): Int =
    TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      value.toFloat(),
      resources.displayMetrics
    ).toInt()

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    val nightMode = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
    isDark = nightMode == Configuration.UI_MODE_NIGHT_YES

    window.setSoftInputMode(
      WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE or
        WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
    )

    val surfaceColor = if (isDark) Color.parseColor("#1A1A2E") else Color.parseColor("#FFFFFF")
    val inputBg = if (isDark) Color.parseColor("#252540") else Color.parseColor("#F3F4F6")
    val replyBg = if (isDark) Color.parseColor("#252540") else Color.parseColor("#F8F9FE")
    val textColor = if (isDark) Color.parseColor("#F8F9FE") else Color.parseColor("#1A1A2E")
    val subTextColor = if (isDark) Color.parseColor("#9CA3AF") else Color.parseColor("#6B7280")
    val primaryColor = if (isDark) Color.parseColor("#8B85FF") else Color.parseColor("#6C63FF")
    val borderColor = if (isDark) Color.parseColor("#2D2D4A") else Color.parseColor("#E5E7EB")

    // Dimmed backdrop (tap outside to close)
    val root = FrameLayout(this).apply {
      setBackgroundColor(Color.parseColor("#80000000"))
      setPadding(dp(18), dp(24), dp(18), dp(24))
      setOnClickListener { finish() }
    }

    // Floating rounded card
    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(16), dp(14), dp(16), dp(16))
      background = GradientDrawable().apply {
        setColor(surfaceColor)
        cornerRadius = dp(20).toFloat()
        setStroke(dp(1), borderColor)
      }
      elevation = dp(12).toFloat()
      isClickable = true
      isFocusable = true
    }

    // Header row
    val header = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply { bottomMargin = dp(10) }
    }

    val title = TextView(this).apply {
      text = "💬 DompetKu Quick Chat"
      setTextColor(textColor)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      typeface = Typeface.DEFAULT_BOLD
      layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
    }

    val closeBtn = TextView(this).apply {
      text = "✕"
      setTextColor(subTextColor)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
      setPadding(dp(8), dp(2), dp(4), dp(2))
      setOnClickListener { finish() }
    }

    header.addView(title)
    header.addView(closeBtn)
    card.addView(header)

    // Inline reply / confirmation box
    val reply = TextView(this).apply {
      text = ""
      visibility = View.GONE
      setTextColor(textColor)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      setLineSpacing(dp(2).toFloat(), 1.15f)
      setPadding(dp(12), dp(10), dp(12), dp(10))
      background = GradientDrawable().apply {
        setColor(replyBg)
        cornerRadius = dp(12).toFloat()
        setStroke(dp(1), borderColor)
      }
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply { bottomMargin = dp(10) }
    }
    replyView = reply
    card.addView(reply)

    // Input row
    val inputRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    }

    val editText = EditText(this).apply {
      hint = "coffee 25k gopay / kopi 25rb..."
      setHintTextColor(subTextColor)
      setTextColor(textColor)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      setPadding(dp(14), dp(10), dp(14), dp(10))
      maxLines = 3
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      imeOptions = EditorInfo.IME_ACTION_SEND
      background = GradientDrawable().apply {
        setColor(inputBg)
        cornerRadius = dp(14).toFloat()
      }
      layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
        marginEnd = dp(8)
      }
      setOnEditorActionListener { _, actionId, _ ->
        if (actionId == EditorInfo.IME_ACTION_SEND) {
          submitMessage()
          true
        } else {
          false
        }
      }
    }
    inputView = editText

    val send = TextView(this).apply {
      text = "Send"
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(dp(16), dp(11), dp(16), dp(11))
      background = GradientDrawable().apply {
        setColor(primaryColor)
        cornerRadius = dp(14).toFloat()
      }
      setOnClickListener { submitMessage() }
    }
    sendBtn = send

    inputRow.addView(editText)
    inputRow.addView(send)
    card.addView(inputRow)

    val cardParams = FrameLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.WRAP_CONTENT,
      Gravity.CENTER
    )
    root.addView(card, cardParams)
    setContentView(root)

    // Auto-focus & show keyboard immediately
    editText.requestFocus()
    handler.postDelayed({
      val imm = getSystemService(INPUT_METHOD_SERVICE) as? InputMethodManager
      imm?.showSoftInput(editText, InputMethodManager.SHOW_IMPLICIT)
    }, 120)
  }

  private fun submitMessage() {
    val text = inputView?.text?.toString()?.trim() ?: ""
    if (text.isEmpty() || activeRequestId != null) return

    val requestId = UUID.randomUUID().toString()
    activeRequestId = requestId

    sendBtn?.isEnabled = false
    sendBtn?.alpha = 0.6f
    sendBtn?.text = "..."

    val timeoutRunnable = Runnable {
      if (activeRequestId == requestId) {
        QuickChatResultBridge.unregister(requestId)
        showReply(false, "Timed out. Please try again.")
      }
    }
    handler.postDelayed(timeoutRunnable, 12_000L)

    QuickChatResultBridge.register(requestId) { ok, replyText ->
      handler.post {
        handler.removeCallbacks(timeoutRunnable)
        if (activeRequestId == requestId) {
          showReply(ok, replyText)
        }
      }
    }

    try {
      val serviceIntent = Intent(this, QuickChatHeadlessService::class.java).apply {
        putExtra("requestId", requestId)
        putExtra("text", text)
      }
      startService(serviceIntent)
      HeadlessJsTaskService.acquireWakeLockNow(this)
    } catch (e: Exception) {
      handler.removeCallbacks(timeoutRunnable)
      QuickChatResultBridge.unregister(requestId)
      showReply(false, e.message ?: "Failed to start Quick Chat task.")
    }
  }

  private fun showReply(ok: Boolean, message: String) {
    activeRequestId = null
    sendBtn?.isEnabled = true
    sendBtn?.alpha = 1f
    sendBtn?.text = "Send"

    val accent = if (ok) {
      if (isDark) Color.parseColor("#00E5A8") else Color.parseColor("#00A87E")
    } else {
      if (isDark) Color.parseColor("#FF8585") else Color.parseColor("#E85555")
    }
    val replyBg = if (isDark) Color.parseColor("#252540") else Color.parseColor("#F8F9FE")

    replyView?.apply {
      visibility = View.VISIBLE
      text = message
      background = GradientDrawable().apply {
        setColor(replyBg)
        cornerRadius = dp(12).toFloat()
        setStroke(dp(1), accent)
      }
    }

    if (ok) {
      inputView?.setText("")
    }
  }

  override fun onDestroy() {
    activeRequestId?.let { QuickChatResultBridge.unregister(it) }
    handler.removeCallbacksAndMessages(null)
    super.onDestroy()
  }

  override fun finish() {
    super.finish()
    @Suppress("DEPRECATION")
    overridePendingTransition(0, 0)
  }
}
