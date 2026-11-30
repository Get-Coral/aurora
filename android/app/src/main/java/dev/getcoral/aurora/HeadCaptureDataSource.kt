package dev.getcoral.aurora

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.TransferListener
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Passes the player's reads through unchanged and keeps a copy of the first [limit] bytes of the
 * stream, as the player downloads them from the start of the file anyway (for [MatroskaChapters]).
 * Nothing is requested on top of what the player asks for. [onHead] runs on a loading thread for
 * each read from the start (the player may read the header, jump to the index at the end and come
 * back), until it answers that it has what it needs.
 */
@OptIn(UnstableApi::class)
class HeadCaptureDataSource
private constructor(
    private val upstream: DataSource,
    private val limit: Int,
    private val done: AtomicBoolean,
    private val onHead: (bytes: ByteArray, length: Int) -> Boolean,
) : DataSource {

  class Factory(
      private val upstream: DataSource.Factory,
      private val limit: Int,
      private val onHead: (bytes: ByteArray, length: Int) -> Boolean,
  ) : DataSource.Factory {
    private val done = AtomicBoolean(false)

    override fun createDataSource(): DataSource =
        HeadCaptureDataSource(upstream.createDataSource(), limit, done, onHead)
  }

  private var buffer: ByteArray? = null
  private var length = 0

  override fun addTransferListener(transferListener: TransferListener) =
      upstream.addTransferListener(transferListener)

  override fun open(dataSpec: DataSpec): Long {
    // Only a read from the very start of a remote file: not subtitles from the cache.
    val remote = dataSpec.uri.scheme?.startsWith("http") == true
    buffer = if (!done.get() && remote && dataSpec.position == 0L) ByteArray(limit) else null
    length = 0
    return upstream.open(dataSpec)
  }

  override fun read(target: ByteArray, offset: Int, length: Int): Int {
    val read = upstream.read(target, offset, length)
    val buffer = buffer
    if (read > 0 && buffer != null) {
      val copied = minOf(read, buffer.size - this.length)
      System.arraycopy(target, offset, buffer, this.length, copied)
      this.length += copied
      if (this.length == buffer.size) deliver()
    }
    return read
  }

  private fun deliver() {
    val buffer = buffer ?: return
    this.buffer = null
    if (length > 0 && !done.get() && onHead(buffer, length)) done.set(true)
  }

  override fun getUri(): Uri? = upstream.uri

  override fun getResponseHeaders(): Map<String, List<String>> = upstream.responseHeaders

  override fun close() {
    // A short file, or the player jumped elsewhere: what was read still counts.
    deliver()
    upstream.close()
  }
}
