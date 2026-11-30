package dev.getcoral.aurora

import android.os.Handler
import android.os.Looper
import java.util.UUID

/**
 * Online subtitles (OpenSubtitles) for [TvPlayerActivity]. Only the web app can download them (it
 * holds the API key, or asks Aurora's server), so the player asks it through [AuroraPlayerPlugin]
 * and gets the WebVTT text back here.
 */
object OnlineSubtitleBridge {
  private val main = Handler(Looper.getMainLooper())

  /** Set by the plugin while its player is open: sends a request to the web app. */
  @Volatile var send: ((requestId: String, subtitleId: String) -> Unit)? = null

  private val waiting = mutableMapOf<String, (String?) -> Unit>()

  /** Asks for a subtitle; [done] runs on the main thread with its WebVTT text, or null. */
  fun fetch(subtitleId: String, done: (String?) -> Unit) {
    val send = send
    if (send == null) {
      main.post { done(null) }
      return
    }
    val requestId = UUID.randomUUID().toString()
    synchronized(waiting) { waiting[requestId] = done }
    send(requestId, subtitleId)
  }

  /** The web app's answer. */
  fun deliver(requestId: String, content: String?) {
    val done = synchronized(waiting) { waiting.remove(requestId) } ?: return
    main.post { done(content) }
  }

  /** The player closed: nobody is waiting any more. */
  fun clear() {
    send = null
    synchronized(waiting) { waiting.clear() }
  }
}
