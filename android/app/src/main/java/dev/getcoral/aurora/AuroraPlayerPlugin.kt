package dev.getcoral.aurora

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.util.Base64
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Hands an IPTV film or episode (or a live channel with Dolby-only audio) from the web player to
 * [TvPlayerActivity] and resolves, once the viewer is back, with where they got to.
 *
 * While the player is open, it asks the web app for online subtitles with an
 * `onlineSubtitleRequest` event, answered through [provideOnlineSubtitle].
 */
@CapacitorPlugin(name = "AuroraPlayer")
class AuroraPlayerPlugin : Plugin() {

  @PluginMethod
  fun open(call: PluginCall) {
    val url = call.getString("url")
    val itemId = call.getString("itemId")
    if (url.isNullOrBlank() || itemId.isNullOrBlank()) {
      call.reject("itemId and url are required")
      return
    }
    val intent =
        Intent(context, TvPlayerActivity::class.java).apply {
          putExtra(TvPlayerActivity.EXTRA_ITEM_ID, itemId)
          putExtra(TvPlayerActivity.EXTRA_TITLE, call.getString("title", ""))
          putExtra(TvPlayerActivity.EXTRA_SUBTITLE, call.getString("subtitle", ""))
          putExtra(TvPlayerActivity.EXTRA_LOCALE, call.getString("locale", ""))
          putExtra(TvPlayerActivity.EXTRA_LABELS, labels(call.getObject("labels")))
          putExtra(TvPlayerActivity.EXTRA_URL, url)
          putExtra(TvPlayerActivity.EXTRA_POSITION_MS, call.getDouble("positionMs", 0.0)!!.toLong())
          putExtra(TvPlayerActivity.EXTRA_DURATION_MS, call.getDouble("durationMs", 0.0)!!.toLong())
          putExtra(TvPlayerActivity.EXTRA_FORMAT, call.getString("format", ""))
          putExtra(TvPlayerActivity.EXTRA_FALLBACK_URL, call.getString("fallbackUrl", ""))
          putExtra(TvPlayerActivity.EXTRA_USER_AGENT, call.getString("userAgent", ""))
          putExtra(TvPlayerActivity.EXTRA_ARTWORK_URL, call.getString("artworkUrl", ""))
          putExtra(TvPlayerActivity.EXTRA_LIVE, call.getBoolean("live", false) == true)
          putExtra(TvPlayerActivity.EXTRA_NEXT_TITLE, call.getString("nextTitle", ""))
          putExtra(TvPlayerActivity.EXTRA_NEXT_SUBTITLE, call.getString("nextSubtitle", ""))
          putExtra(TvPlayerActivity.EXTRA_INTRO_LENGTH_MS, call.getDouble("introLengthMs", 0.0)!!.toLong())
          putExtra(TvPlayerActivity.EXTRA_INTRO_FROM_MS, call.getDouble("introFromMs", 0.0)!!.toLong())
          putExtra(TvPlayerActivity.EXTRA_INTRO_UNTIL_MS, call.getDouble("introUntilMs", 0.0)!!.toLong())
          putExtra(
              TvPlayerActivity.EXTRA_INTRO_SEGMENT_START_MS,
              call.getDouble("introSegmentStartMs", -1.0)!!.toLong())
          putExtra(
              TvPlayerActivity.EXTRA_INTRO_SEGMENT_END_MS,
              call.getDouble("introSegmentEndMs", -1.0)!!.toLong())
          putExtra(TvPlayerActivity.EXTRA_INTRO_HEAD, hashes(call.getString("introHead", "")))
          putExtra(
              TvPlayerActivity.EXTRA_INTRO_HEAD_LENGTH_MS,
              call.getDouble("introHeadLengthMs", 0.0)!!.toLong())
          putExtra(TvPlayerActivity.EXTRA_INTRO_COLLECT, call.getBoolean("introCollect", false) == true)
          onlineSubtitles(call.getArray("onlineSubtitles")).let { (ids, labels, languages) ->
            putExtra(TvPlayerActivity.EXTRA_ONLINE_SUBTITLE_IDS, ids)
            putExtra(TvPlayerActivity.EXTRA_ONLINE_SUBTITLE_LABELS, labels)
            putExtra(TvPlayerActivity.EXTRA_ONLINE_SUBTITLE_LANGUAGES, languages)
          }
        }
    OnlineSubtitleBridge.send = { requestId, subtitleId ->
      notifyListeners(
          "onlineSubtitleRequest",
          JSObject().apply {
            put("requestId", requestId)
            put("id", subtitleId)
          })
    }
    startActivityForResult(call, intent, "playerClosed")
  }

  /** The web app's answer to an `onlineSubtitleRequest`: the WebVTT text, or nothing on failure. */
  @PluginMethod
  fun provideOnlineSubtitle(call: PluginCall) {
    val requestId = call.getString("requestId")
    if (requestId.isNullOrBlank()) {
      call.reject("requestId is required")
      return
    }
    OnlineSubtitleBridge.deliver(requestId, call.getString("content")?.takeIf { it.isNotBlank() })
    call.resolve()
  }

  /** The subtitles the web app found online, as three lists the intent can carry. */
  private fun onlineSubtitles(list: JSArray?): Triple<Array<String>, Array<String>, Array<String>> {
    val ids = mutableListOf<String>()
    val labels = mutableListOf<String>()
    val languages = mutableListOf<String>()
    for (index in 0 until (list?.length() ?: 0)) {
      val entry = list?.optJSONObject(index) ?: continue
      val id = entry.optString("id").takeIf { it.isNotBlank() } ?: continue
      ids += id
      labels += entry.optString("label").ifBlank { id }
      languages += entry.optString("language")
    }
    return Triple(ids.toTypedArray(), labels.toTypedArray(), languages.toTypedArray())
  }

  /** Fingerprint hashes travel to and from the web app as base64 of little-endian 32-bit ints. */
  private fun hashes(base64: String?): IntArray {
    if (base64.isNullOrBlank()) return IntArray(0)
    val bytes = runCatching { Base64.decode(base64, Base64.DEFAULT) }.getOrNull() ?: return IntArray(0)
    val buffer = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asIntBuffer()
    return IntArray(buffer.remaining()).also { buffer.get(it) }
  }

  private fun base64(hashes: IntArray): String {
    val buffer = ByteBuffer.allocate(hashes.size * 4).order(ByteOrder.LITTLE_ENDIAN)
    buffer.asIntBuffer().put(hashes)
    return Base64.encodeToString(buffer.array(), Base64.NO_WRAP)
  }

  /** The web app's own words for the controls, so the player speaks the viewer's language. */
  private fun labels(labels: JSObject?): Bundle =
      Bundle().apply {
        val keys = labels?.keys() ?: return@apply
        for (key in keys) labels.getString(key)?.let { putString(key, it) }
      }

  @ActivityCallback
  private fun playerClosed(call: PluginCall?, result: ActivityResult) {
    OnlineSubtitleBridge.clear()
    if (call == null) return
    val data = result.data
    if (result.resultCode != Activity.RESULT_OK || data == null) {
      // The player went away without saying where the viewer was (the system closed it).
      call.resolve(
          JSObject().apply {
            put("positionMs", -1)
            put("ended", false)
            put("next", false)
          })
      return
    }
    call.resolve(
        JSObject().apply {
          put("positionMs", data.getLongExtra(TvPlayerActivity.EXTRA_POSITION_MS, -1L))
          put("durationMs", data.getLongExtra(TvPlayerActivity.EXTRA_DURATION_MS, 0L))
          put("ended", data.getBooleanExtra(TvPlayerActivity.EXTRA_ENDED, false))
          put("next", data.getBooleanExtra(TvPlayerActivity.EXTRA_NEXT, false))
          put("introStartMs", data.getLongExtra(TvPlayerActivity.EXTRA_INTRO_START_MS, -1L))
          put("introEndMs", data.getLongExtra(TvPlayerActivity.EXTRA_INTRO_END_MS, -1L))
          data.getStringExtra(TvPlayerActivity.EXTRA_INTRO_SEGMENT_SOURCE)?.let { source ->
            put("introSegmentStartMs", data.getLongExtra(TvPlayerActivity.EXTRA_INTRO_SEGMENT_START_MS, -1L))
            put("introSegmentEndMs", data.getLongExtra(TvPlayerActivity.EXTRA_INTRO_SEGMENT_END_MS, -1L))
            put("introSegmentSource", source)
          }
          data.getIntArrayExtra(TvPlayerActivity.EXTRA_FINGERPRINT)?.let { put("fingerprint", base64(it)) }
          data.getStringExtra(TvPlayerActivity.EXTRA_ERROR)?.let { put("error", it) }
        })
  }
}
