package dev.getcoral.aurora

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.exp
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * An audio fingerprint for finding a series' intro (Haitsma and Kalker's): the sound is brought
 * down to [SAMPLE_RATE] Hz mono, and every [HOP] samples a window of [WINDOW] samples gives one
 * 32-bit hash, from whether the energy difference between neighbouring frequency bands (33 bands
 * from 300 to 2000 Hz) grew or shrank since the previous frame. The same sound from two files
 * hashes alike up to a few bits; silence hashes to 0.
 *
 * The web app compares these (src/lib/player/intro-fingerprint.ts, which has the same constants).
 */
class IntroFingerprinter(private val onFrame: (frame: Int, hash: Int) -> Unit) {

  companion object {
    const val SAMPLE_RATE = 5512
    const val WINDOW = 2048
    const val HOP = 256
    const val FRAME_SECONDS = HOP.toDouble() / SAMPLE_RATE
    private const val BANDS = 33
    private const val MIN_HZ = 300.0
    private const val MAX_HZ = 2000.0
    /** About −50 dBFS: quieter windows are silence. */
    private const val SILENCE_RMS = 0.003

    private val hann = DoubleArray(WINDOW) { 0.5 - 0.5 * cos(2 * PI * it / (WINDOW - 1)) }
    private val bandEdges =
        IntArray(BANDS + 1) {
          val hz = MIN_HZ * exp(ln(MAX_HZ / MIN_HZ) * it / BANDS)
          (hz * WINDOW / SAMPLE_RATE).roundToInt()
        }
    private val cosTable = DoubleArray(WINDOW / 2) { cos(2 * PI * it / WINDOW) }
    private val sinTable = DoubleArray(WINDOW / 2) { sin(2 * PI * it / WINDOW) }
    private val bitReversed =
        IntArray(WINDOW) {
          var reversed = 0
          var value = it
          var bits = Integer.numberOfTrailingZeros(WINDOW)
          while (bits-- > 0) {
            reversed = (reversed shl 1) or (value and 1)
            value = value shr 1
          }
          reversed
        }
  }

  // Resampling: a box filter over one output sample's worth of input keeps higher frequencies from
  // folding into the bands, then linear interpolation lands on the output grid.
  private var step = 1.0
  private var box = FloatArray(1)
  private var boxIndex = 0
  private var boxSum = 0.0
  private var inputIndex = -1L
  private var nextOutput = 0.0
  private var previous = 0.0

  private val window = DoubleArray(WINDOW)
  private var written = 0L
  private var frame = 0
  private val re = DoubleArray(WINDOW)
  private val im = DoubleArray(WINDOW)
  private val bands = DoubleArray(BANDS)
  private val previousBands = DoubleArray(BANDS)
  private var hasPrevious = false

  /** Starts over, for audio at [inputRate] Hz. Frames count from 0 again. */
  fun reset(inputRate: Int) {
    if (inputRate <= 0) return
    step = inputRate.toDouble() / SAMPLE_RATE
    box = FloatArray(maxOf(1, step.roundToInt()))
    boxIndex = 0
    boxSum = 0.0
    inputIndex = -1
    nextOutput = 0.0
    previous = 0.0
    written = 0
    frame = 0
    hasPrevious = false
  }

  /** One mono sample, from −1 to 1, at the input rate. */
  fun add(sample: Float) {
    boxSum += sample - box[boxIndex]
    box[boxIndex] = sample
    boxIndex = (boxIndex + 1) % box.size
    val filtered = boxSum / box.size
    inputIndex++
    if (inputIndex == 0L) previous = filtered
    while (nextOutput <= inputIndex) {
      val t = nextOutput - (inputIndex - 1)
      push(previous + (filtered - previous) * t.coerceIn(0.0, 1.0))
      nextOutput += step
    }
    previous = filtered
  }

  private fun push(value: Double) {
    window[(written % WINDOW).toInt()] = value
    written++
    if (written >= WINDOW && (written - WINDOW) % HOP == 0L) emit()
  }

  private fun emit() {
    val oldest = (written % WINDOW).toInt()
    var energy = 0.0
    for (i in 0 until WINDOW) {
      val value = window[(oldest + i) % WINDOW]
      energy += value * value
      re[bitReversed[i]] = value * hann[i]
      im[bitReversed[i]] = 0.0
    }
    fft()
    for (band in 0 until BANDS) {
      var sum = 0.0
      for (bin in bandEdges[band] until maxOf(bandEdges[band] + 1, bandEdges[band + 1])) {
        sum += re[bin] * re[bin] + im[bin] * im[bin]
      }
      bands[band] = sum
    }
    var hash = 0
    if (hasPrevious && sqrt(energy / WINDOW) >= SILENCE_RMS) {
      for (bit in 0 until BANDS - 1) {
        val now = bands[bit] - bands[bit + 1]
        val before = previousBands[bit] - previousBands[bit + 1]
        if (now - before > 0) hash = hash or (1 shl bit)
      }
    }
    bands.copyInto(previousBands)
    hasPrevious = true
    onFrame(frame++, hash)
  }

  /** In place, on [re] and [im] already in bit-reversed order. */
  private fun fft() {
    var size = 2
    while (size <= WINDOW) {
      val half = size / 2
      val stride = WINDOW / size
      var start = 0
      while (start < WINDOW) {
        for (k in 0 until half) {
          val c = cosTable[k * stride]
          val s = -sinTable[k * stride]
          val a = start + k
          val b = a + half
          val tre = re[b] * c - im[b] * s
          val tim = re[b] * s + im[b] * c
          re[b] = re[a] - tre
          im[b] = im[a] - tim
          re[a] += tre
          im[a] += tim
        }
        start += size
      }
      size *= 2
    }
  }
}
