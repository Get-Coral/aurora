package dev.getcoral.aurora

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer

/**
 * Listens to the sound [TvPlayerActivity] plays, unchanged, and fingerprints it for finding the
 * intro ([IntroFingerprinter]), with each frame's place in the episode (the stream's position at
 * the last flush, which a seek causes, plus what was played since).
 *
 * Only decoded 16-bit sound passes through audio processors: with Dolby passed through to the TV
 * or receiver, there is nothing to listen to and [active] stays false.
 */
@OptIn(UnstableApi::class)
class IntroAudioTap(private val onFrame: (timeMs: Long, hash: Int) -> Unit) : BaseAudioProcessor() {

  @Volatile var active = false
    private set

  private var channels = 0
  private var sampleRate = 0
  private var baseMs = 0L
  private val fingerprinter =
      IntroFingerprinter { frame, hash ->
        onFrame(baseMs + IntroDetector.timeOf(frame.toLong()), hash)
      }

  override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
    if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) {
      active = false
      return AudioFormat.NOT_SET
    }
    channels = inputAudioFormat.channelCount
    sampleRate = inputAudioFormat.sampleRate
    active = true
    return inputAudioFormat
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val remaining = inputBuffer.remaining()
    if (remaining == 0) return
    val frameBytes = 2 * channels
    var position = inputBuffer.position()
    while (position + frameBytes <= inputBuffer.limit()) {
      var sum = 0
      for (channel in 0 until channels) sum += inputBuffer.getShort(position + 2 * channel)
      fingerprinter.add(sum / (channels * 32768f))
      position += frameBytes
    }
    replaceOutputBuffer(remaining).put(inputBuffer).flip()
  }

  override fun onFlush(streamMetadata: AudioProcessor.StreamMetadata) {
    baseMs = streamMetadata.positionOffsetUs / 1000
    fingerprinter.reset(sampleRate)
  }

  override fun onReset() {
    active = false
    baseMs = 0
  }
}
