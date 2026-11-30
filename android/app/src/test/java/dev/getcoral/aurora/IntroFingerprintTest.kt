package dev.getcoral.aurora

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class IntroFingerprintTest {

  /** Tune-like sound: notes of a quarter second with a few harmonics, the same for a given seed. */
  private fun melody(seconds: Double, rate: Int, seed: Int): FloatArray {
    val random = Random(seed)
    val notes = DoubleArray((seconds * 4).toInt() + 1) { 200.0 + random.nextDouble() * 1500 }
    return FloatArray((seconds * rate).toInt()) { i ->
      val t = i.toDouble() / rate
      val f = notes[(t * 4).toInt()]
      (0.3 * sin(2 * PI * f * t) + 0.15 * sin(4 * PI * f * t) + 0.08 * sin(6 * PI * f * t)).toFloat()
    }
  }

  private fun episode(coldOpen: Double, intro: FloatArray, rate: Int, seed: Int) =
      melody(coldOpen, rate, seed) + intro + melody(60.0, rate, seed + 1)

  /** Each frame's time in ms and hash, as the audio tap reports them. */
  private fun fingerprint(samples: FloatArray, rate: Int): List<Pair<Long, Int>> {
    val frames = mutableListOf<Pair<Long, Int>>()
    val fingerprinter =
        IntroFingerprinter { frame, hash -> frames += IntroDetector.timeOf(frame.toLong()) to hash }
    fingerprinter.reset(rate)
    samples.forEach(fingerprinter::add)
    return frames
  }

  private fun hashAt(frames: List<Pair<Long, Int>>, seconds: Double) =
      frames[(seconds / IntroFingerprinter.FRAME_SECONDS).roundToInt()].second

  @Test
  fun theSameSoundHashesAlikeInTwoFiles() {
    val introA = melody(40.0, 48_000, 7)
    val introB = melody(40.0, 44_100, 7)
    val a = fingerprint(episode(12.0, introA, 48_000, 100), 48_000)
    val b = fingerprint(episode(31.37, introB, 44_100, 200), 44_100)
    var same = 0
    var different = 0
    val count = 300
    for (i in 0 until count) {
      val t = 2.0 + i * IntroFingerprinter.FRAME_SECONDS
      same += IntroDetector.bitErrors(hashAt(a, 12.0 + t), hashAt(b, 31.37 + t))
      different += IntroDetector.bitErrors(hashAt(a, 12.0 + t), hashAt(b, 1.0 + t))
    }
    val sameAverage = same.toDouble() / count
    val differentAverage = different.toDouble() / count
    assertTrue("same sound: $sameAverage bits", sameAverage < 8)
    assertTrue("different sound: $differentAverage bits", differentAverage > 12)
  }

  @Test
  fun silenceHashesToZero() {
    val frames = fingerprint(FloatArray(48_000 * 3), 48_000)
    assertTrue(frames.isNotEmpty())
    assertTrue(frames.all { it.second == 0 })
  }

  @Test
  fun recognisesTheIntroLiveAfterAnyColdOpen() {
    val intro = melody(45.0, 48_000, 11)
    val learned = fingerprint(episode(20.0, intro, 48_000, 1), 48_000)
    val start = (20.0 / IntroFingerprinter.FRAME_SECONDS).roundToInt()
    val head = IntArray(96) { learned[start + it].second }

    var found = -1L
    val detector = IntroDetector(head, collect = true) { found = it }
    fingerprint(episode(73.4, intro, 48_000, 2), 48_000).forEach { (time, hash) ->
      detector.onFrame(time, hash)
    }
    assertTrue("found at $found", abs(found - 73_400) < 400)
    assertTrue(detector.opening().size > 2000)
  }

  @Test
  fun hearsNoIntroThatIsNotThere() {
    val head = IntArray(96) { fingerprint(melody(20.0, 48_000, 5), 48_000)[60 + it].second }
    var found = -1L
    val detector = IntroDetector(head, collect = false) { found = it }
    fingerprint(melody(120.0, 48_000, 6), 48_000).forEach { (time, hash) ->
      detector.onFrame(time, hash)
    }
    assertEquals(-1L, found)
  }

  @Test
  fun collectsTheOpeningOnlyFromTheStart() {
    val detector = IntroDetector(null, collect = true) {}
    for (frame in 200L until 400L) detector.onFrame(IntroDetector.timeOf(frame), 1)
    assertEquals(0, detector.opening().size)
    for (frame in 0L until 200L) detector.onFrame(IntroDetector.timeOf(frame), 1)
    assertEquals(400, detector.opening().size)
  }
}
