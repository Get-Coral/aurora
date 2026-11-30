package dev.getcoral.aurora

/**
 * Chapters from the start of a Matroska (MKV) file. Media3 skips them, but releases often mark an
 * episode's intro ("Intro", "Opening") as one. mkvmerge writes the chapters before the first
 * cluster, so the bytes the player downloads first ([HeadCaptureDataSource]) usually hold them;
 * chapters further in the file are left alone, as reading them would mean another request.
 */
object MatroskaChapters {

  class Chapter(val startMs: Long, val endMs: Long?, val name: String)

  class Intro(val startMs: Long, val endMs: Long)

  /** The chapters found, and whether more of the file could hold any (cut off before them). */
  class Head(val chapters: List<Chapter>, val complete: Boolean)

  private const val EBML = 0x1A45DFA3L
  private const val SEGMENT = 0x18538067L
  private const val CLUSTER = 0x1F43B675L
  private const val CHAPTERS = 0x1043A770L
  private const val EDITION_ENTRY = 0x45B9L
  private const val CHAPTER_ATOM = 0xB6L
  private const val CHAPTER_TIME_START = 0x91L
  private const val CHAPTER_TIME_END = 0x92L
  private const val CHAPTER_FLAG_HIDDEN = 0x98L
  private const val CHAPTER_DISPLAY = 0x80L
  private const val CHAP_STRING = 0x85L

  private val INTRO_NAME =
      Regex(
          """\b(intro|opening( credits| titles?)?|op|title sequence|main titles?|g[ée]n[ée]rique( de d[ée]but)?|vorspann)\b""",
          RegexOption.IGNORE_CASE,
      )
  private const val MIN_INTRO_MS = 5_000L
  private const val MAX_INTRO_MS = 5 * 60_000L
  private const val LATEST_INTRO_MS = 15 * 60_000L

  private class Element(val id: Long, val dataStart: Int, val size: Long) {
    /** Where the element ends, or -1 for "unknown size" (until its parent ends). */
    val end: Long
      get() = if (size < 0) -1 else dataStart + size
  }

  private class Reader(val bytes: ByteArray, val length: Int) {
    /** An element ID (marker bits kept) or size (marker bits dropped; -1 when unknown). */
    fun vint(at: Int, keepMarker: Boolean): Pair<Long, Int>? {
      if (at >= length) return null
      val first = bytes[at].toInt() and 0xFF
      if (first == 0) return null
      val width = Integer.numberOfLeadingZeros(first) - 23
      if (width > 8 || at + width > length) return null
      var value = (if (keepMarker) first else first and (0xFF shr width)).toLong()
      var allOnes = value == (0xFF shr width).toLong()
      for (i in 1 until width) {
        val byte = bytes[at + i].toInt() and 0xFF
        if (byte != 0xFF) allOnes = false
        value = (value shl 8) or byte.toLong()
      }
      return Pair(if (!keepMarker && allOnes) -1L else value, width)
    }

    fun element(at: Int): Element? {
      val (id, idWidth) = vint(at, keepMarker = true) ?: return null
      val (size, sizeWidth) = vint(at + idWidth, keepMarker = false) ?: return null
      return Element(id, at + idWidth + sizeWidth, size)
    }

    fun unsigned(element: Element): Long {
      var value = 0L
      for (i in 0 until element.size.toInt().coerceAtMost(8)) {
        value = (value shl 8) or (bytes[element.dataStart + i].toLong() and 0xFF)
      }
      return value
    }

    fun text(element: Element): String {
      val size = element.size.toInt().coerceAtMost(length - element.dataStart).coerceAtLeast(0)
      return String(bytes, element.dataStart, size, Charsets.UTF_8).trimEnd('\u0000').trim()
    }

    /** The children of the bytes from [from] to [to], stopping at anything cut off. */
    fun children(from: Int, to: Long): List<Element> {
      val result = mutableListOf<Element>()
      var at = from
      val limit = if (to < 0) length.toLong() else minOf(to, length.toLong())
      while (at < limit) {
        val element = element(at) ?: break
        result += element
        if (element.end < 0 || element.end > length) break
        at = element.end.toInt()
      }
      return result
    }
  }

  /** The chapters in the first [length] bytes of a file, or nothing when it isn't Matroska. */
  fun parse(bytes: ByteArray, length: Int): List<Chapter> = read(bytes, length).chapters

  /**
   * Like [parse], and says whether the answer is final: chapters found, the first cluster reached
   * (mkvmerge writes chapters before it), or not a Matroska file at all.
   */
  fun read(bytes: ByteArray, length: Int): Head {
    val reader = Reader(bytes, length)
    val header = reader.element(0) ?: return Head(emptyList(), complete = length >= 4)
    if (header.id != EBML) return Head(emptyList(), complete = true)
    if (header.end < 0 || header.end >= length) return Head(emptyList(), complete = false)
    val segment = reader.element(header.end.toInt()) ?: return Head(emptyList(), complete = false)
    if (segment.id != SEGMENT) return Head(emptyList(), complete = true)
    for (element in reader.children(segment.dataStart, segment.end)) {
      if (element.id == CLUSTER) return Head(emptyList(), complete = true)
      if (element.id != CHAPTERS) continue
      if (element.end < 0 || element.end > length) return Head(emptyList(), complete = false)
      val chapters = mutableListOf<Chapter>()
      for (edition in reader.children(element.dataStart, element.end)) {
        if (edition.id != EDITION_ENTRY || edition.end < 0) continue
        atoms(reader, edition, chapters)
        if (chapters.isNotEmpty()) break // the first edition is the default one
      }
      return Head(chapters.sortedBy { it.startMs }, complete = true)
    }
    return Head(emptyList(), complete = false)
  }

  private fun atoms(reader: Reader, parent: Element, into: MutableList<Chapter>) {
    for (atom in reader.children(parent.dataStart, parent.end)) {
      if (atom.id != CHAPTER_ATOM || atom.end < 0) continue
      var start: Long? = null
      var end: Long? = null
      var hidden = false
      var name = ""
      for (child in reader.children(atom.dataStart, atom.end)) {
        when (child.id) {
          CHAPTER_TIME_START -> start = reader.unsigned(child) / 1_000_000
          CHAPTER_TIME_END -> end = reader.unsigned(child) / 1_000_000
          CHAPTER_FLAG_HIDDEN -> hidden = reader.unsigned(child) != 0L
          CHAPTER_DISPLAY ->
              if (name.isEmpty()) {
                reader.children(child.dataStart, child.end)
                    .firstOrNull { it.id == CHAP_STRING }
                    ?.let { name = reader.text(it) }
              }
        }
      }
      if (start != null && !hidden) into += Chapter(start, end, name)
      atoms(reader, atom, into) // nested chapters
    }
  }

  /** The chapter that is the intro, by its name, ending at its end or the next chapter. */
  fun intro(chapters: List<Chapter>): Intro? {
    for ((index, chapter) in chapters.withIndex()) {
      if (!INTRO_NAME.containsMatchIn(chapter.name) || chapter.startMs > LATEST_INTRO_MS) continue
      val end =
          chapter.endMs?.takeIf { it > chapter.startMs }
              ?: chapters.getOrNull(index + 1)?.startMs
              ?: continue
      if (end - chapter.startMs in MIN_INTRO_MS..MAX_INTRO_MS) return Intro(chapter.startMs, end)
    }
    return null
  }
}
