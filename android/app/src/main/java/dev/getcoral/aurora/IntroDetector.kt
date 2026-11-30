package dev.getcoral.aurora

import kotlin.math.roundToLong

/**
 * What [TvPlayerActivity] does with the fingerprints of the sound it plays (see
 * [IntroFingerprinter]), frame by frame with each frame's place in the episode:
 * - Collects the episode's opening minutes, for the web app to find the season's intro in (it
 *   compares two episodes) or to learn the intro's sound from, when the intro is known otherwise.
 * - Listens for an intro the web app already knows ([head]: its first seconds), and reports where
 *   it starts in this episode.
 *
 * Frames arrive on the playback thread; the activity reads the results on the main thread.
 */
class IntroDetector(
    private val head: IntArray?,
    collect: Boolean,
    private val onIntroStart: (startMs: Long) -> Unit,
) {
  companion object {
    /** How much of an episode's opening is collected and searched. */
    const val OPENING_MS = 10 * 60 * 1000L
    /** Frames agree when on average no more than this many of their 32 bits differ. */
    private const val MAX_BIT_ERRORS = 8.0
    /** Collected frames count as the opening when they start this close to the beginning. */
    private const val MAX_FIRST_FRAME = 3

    fun frameOf(timeMs: Long) = (timeMs / 1000.0 / IntroFingerprinter.FRAME_SECONDS).roundToLong()

    fun timeOf(frame: Long) = (frame * IntroFingerprinter.FRAME_SECONDS * 1000).roundToLong()

    fun bitErrors(a: Int, b: Int) = if (a == 0 || b == 0) 32 else Integer.bitCount(a xor b)
  }

  private val frames = if (collect) IntArray(frameOf(OPENING_MS).toInt()) else null
  private val filled = frames?.let { BooleanArray(it.size) }

  // The last head.size frames heard in a row, for listening.
  private val recent = IntArray(head?.size ?: 0)
  private var recentCount = 0
  private var lastFrame = Long.MIN_VALUE
  @Volatile var introStartMs = -1L
    private set

  @Synchronized
  fun onFrame(timeMs: Long, hash: Int) {
    val frame = frameOf(timeMs)
    if (frames != null && filled != null && frame >= 0 && frame < frames.size) {
      frames[frame.toInt()] = hash
      filled[frame.toInt()] = true
    }
    listen(frame, hash)
  }

  private fun listen(frame: Long, hash: Int) {
    val head = head ?: return
    if (head.isEmpty() || introStartMs >= 0 || timeOf(frame) > OPENING_MS) return
    // A seek breaks the run: start listening again from here.
    if (frame != lastFrame + 1) recentCount = 0
    lastFrame = frame
    recent[(recentCount % recent.size)] = hash
    recentCount++
    if (recentCount < recent.size) return
    var errors = 0
    var sounding = 0
    for (i in head.indices) {
      val heard = recent[(recentCount + i) % recent.size]
      if (heard != 0) sounding++
      errors += bitErrors(heard, head[i])
    }
    // Quiet stretches would match a quiet head: most of what's heard must have sound.
    if (sounding >= head.size * 3 / 4 && errors.toDouble() / head.size <= MAX_BIT_ERRORS) {
      val start = timeOf(frame - head.size + 1)
      introStartMs = start
      onIntroStart(start)
    }
  }

  /** The opening collected without a break from the beginning, or nothing. */
  @Synchronized
  fun opening(): IntArray {
    val frames = frames ?: return IntArray(0)
    val filled = filled ?: return IntArray(0)
    val first = (0..MAX_FIRST_FRAME).firstOrNull { filled[it] } ?: return IntArray(0)
    var end = first
    while (end < frames.size && filled[end]) end++
    // Frames before the first one heard (a few, after a start at 0.1 s) count as silence.
    return frames.copyOfRange(0, end)
  }
}
