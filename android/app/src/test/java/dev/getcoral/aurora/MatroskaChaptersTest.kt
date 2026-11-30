package dev.getcoral.aurora

import java.io.ByteArrayOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MatroskaChaptersTest {

  private fun element(id: Long, vararg children: ByteArray): ByteArray {
    val payload = ByteArrayOutputStream().apply { children.forEach { write(it) } }.toByteArray()
    val idBytes = ByteArray(8) { (id shr (56 - 8 * it)).toByte() }.dropWhile { it.toInt() == 0 }
    // An 8-byte size, as some muxers write.
    val size = byteArrayOf(0x01) + ByteArray(7) { (payload.size.toLong() shr (48 - 8 * it)).toByte() }
    return idBytes.toByteArray() + size + payload
  }

  private fun uint(id: Long, value: Long) =
      element(id, ByteArray(8) { (value shr (56 - 8 * it)).toByte() })

  private fun text(id: Long, value: String) = element(id, value.toByteArray())

  private fun chapter(name: String, startMs: Long, endMs: Long? = null, hidden: Boolean = false) =
      element(
          0xB6,
          uint(0x91, startMs * 1_000_000),
          *listOfNotNull(
                  endMs?.let { uint(0x92, it * 1_000_000) },
                  if (hidden) uint(0x98, 1) else null,
                  element(0x80, text(0x85, name), text(0x437C, "eng")),
              )
              .toTypedArray(),
      )

  private fun file(vararg chapters: ByteArray, clusterFirst: Boolean = false): ByteArray {
    val chaptersElement = element(0x1043A770, element(0x45B9, *chapters))
    val cluster = element(0x1F43B675, ByteArray(64))
    val segment =
        if (clusterFirst) element(0x18538067, element(0x1549A966), cluster, chaptersElement)
        else element(0x18538067, element(0x1549A966), element(0x1654AE6B), chaptersElement, cluster)
    return element(0x1A45DFA3, text(0x4282, "matroska")) + segment
  }

  @Test
  fun findsTheIntroChapter() {
    val bytes =
        file(
            chapter("Chapter 1", 0),
            chapter("Opening Credits", 95_000),
            chapter("Episode", 182_500),
        )
    val chapters = MatroskaChapters.parse(bytes, bytes.size)
    assertEquals(listOf("Chapter 1", "Opening Credits", "Episode"), chapters.map { it.name })
    val intro = MatroskaChapters.intro(chapters)!!
    assertEquals(95_000L, intro.startMs)
    assertEquals(182_500L, intro.endMs)
  }

  @Test
  fun usesAChapterEndAndSkipsHiddenOnes() {
    val bytes = file(chapter("Intro", 0, hidden = true), chapter("Intro", 10_000, 60_000))
    val intro = MatroskaChapters.intro(MatroskaChapters.parse(bytes, bytes.size))!!
    assertEquals(10_000L, intro.startMs)
    assertEquals(60_000L, intro.endMs)
  }

  @Test
  fun ignoresChaptersWithoutAnIntro() {
    val bytes = file(chapter("Chapter 01", 0), chapter("Chapter 02", 300_000))
    assertNull(MatroskaChapters.intro(MatroskaChapters.parse(bytes, bytes.size)))
  }

  @Test
  fun doesNotLookPastTheFirstCluster() {
    val bytes = file(chapter("Intro", 0, 60_000), clusterFirst = true)
    assertTrue(MatroskaChapters.parse(bytes, bytes.size).isEmpty())
  }

  @Test
  fun saysWhetherMoreBytesCouldHoldChapters() {
    val bytes = file(chapter("Intro", 30_000, 70_000))
    assertTrue(!MatroskaChapters.read(bytes, 60).complete)
    assertTrue(MatroskaChapters.read(bytes, bytes.size).complete)
    val noChapters = file(chapter("Intro", 0, 60_000), clusterFirst = true)
    assertTrue(MatroskaChapters.read(noChapters, noChapters.size).complete)
  }

  @Test
  fun copesWithCutOffBytesAndOtherFiles() {
    val bytes = file(chapter("Intro", 0, 60_000))
    assertTrue(MatroskaChapters.parse(bytes, 40).isEmpty())
    val mp4 = byteArrayOf(0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70) + ByteArray(100)
    assertTrue(MatroskaChapters.parse(mp4, mp4.size).isEmpty())
  }
}
