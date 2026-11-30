package dev.getcoral.aurora

import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.res.ResourcesCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.PlayerControlView
import androidx.media3.ui.PlayerView
import androidx.media3.ui.TimeBar
import java.io.File
import java.util.Locale
import kotlin.math.max

/**
 * A native full-screen player for IPTV films and episodes on Android TV.
 *
 * The WebView plays provider files with Chromium's own decoders, which leave out Dolby audio
 * (AC3/E-AC3: the film plays without sound) and struggle with some MKV files (sound drifts away from
 * the picture). ExoPlayer uses the device's decoders and its Dolby passthrough instead.
 *
 * It looks like the web player in TV mode (layout/aurora_tv_player_controls.xml), with the labels
 * the web app hands over in its own language. Started by [AuroraPlayerPlugin]; the result carries
 * where the viewer got to, which the web player reports to the IPTV store.
 *
 * Live channels come here too when their only audio is Dolby, which the WebView can't decode. Those
 * start at the live edge, without the time bar and skips, and close when the viewer leaves the app
 * (a paused live stream would only keep the provider's connection busy).
 *
 * Episodes get what the web player has for them: a "Next episode" button and, when one ends, an up
 * next card that plays the following episode after a countdown (the web app opens it here again;
 * the result says so). "Skip intro" covers the intro when it's known: from TheIntroDB (the web app
 * looks it up), the file's chapters ([MatroskaChapters], from the bytes the player downloads
 * anyway), or its sound ([IntroDetector] recognises the season's intro, which the web app learned
 * from fingerprints this player collected). Otherwise it shows in the first minutes and reports
 * where the viewer settled after it (src/lib/player/intro-skip.ts). Subtitles the
 * web app found online (OpenSubtitles) are listed next to the file's own, and fetched through
 * [OnlineSubtitleBridge] when picked.
 */
@OptIn(UnstableApi::class)
class TvPlayerActivity : AppCompatActivity() {

  companion object {
    private const val TAG = "AuroraTvPlayer"

    const val EXTRA_ITEM_ID = "dev.getcoral.aurora.player.ITEM_ID"
    const val EXTRA_TITLE = "dev.getcoral.aurora.player.TITLE"
    const val EXTRA_SUBTITLE = "dev.getcoral.aurora.player.SUBTITLE"
    const val EXTRA_URL = "dev.getcoral.aurora.player.URL"
    const val EXTRA_POSITION_MS = "dev.getcoral.aurora.player.POSITION_MS"
    const val EXTRA_DURATION_MS = "dev.getcoral.aurora.player.DURATION_MS"
    const val EXTRA_FORMAT = "dev.getcoral.aurora.player.FORMAT"
    const val EXTRA_FALLBACK_URL = "dev.getcoral.aurora.player.FALLBACK_URL"
    const val EXTRA_USER_AGENT = "dev.getcoral.aurora.player.USER_AGENT"
    const val EXTRA_LOCALE = "dev.getcoral.aurora.player.LOCALE"
    const val EXTRA_LABELS = "dev.getcoral.aurora.player.LABELS"
    const val EXTRA_ENDED = "dev.getcoral.aurora.player.ENDED"
    const val EXTRA_ERROR = "dev.getcoral.aurora.player.ERROR"
    const val EXTRA_ARTWORK_URL = "dev.getcoral.aurora.player.ARTWORK_URL"
    const val EXTRA_LIVE = "dev.getcoral.aurora.player.LIVE"
    const val EXTRA_NEXT_TITLE = "dev.getcoral.aurora.player.NEXT_TITLE"
    const val EXTRA_NEXT_SUBTITLE = "dev.getcoral.aurora.player.NEXT_SUBTITLE"
    const val EXTRA_NEXT = "dev.getcoral.aurora.player.NEXT"
    const val EXTRA_INTRO_LENGTH_MS = "dev.getcoral.aurora.player.INTRO_LENGTH_MS"
    const val EXTRA_INTRO_FROM_MS = "dev.getcoral.aurora.player.INTRO_FROM_MS"
    const val EXTRA_INTRO_UNTIL_MS = "dev.getcoral.aurora.player.INTRO_UNTIL_MS"
    const val EXTRA_INTRO_START_MS = "dev.getcoral.aurora.player.INTRO_START_MS"
    const val EXTRA_INTRO_END_MS = "dev.getcoral.aurora.player.INTRO_END_MS"
    const val EXTRA_INTRO_SEGMENT_START_MS = "dev.getcoral.aurora.player.INTRO_SEGMENT_START_MS"
    const val EXTRA_INTRO_SEGMENT_END_MS = "dev.getcoral.aurora.player.INTRO_SEGMENT_END_MS"
    const val EXTRA_INTRO_SEGMENT_SOURCE = "dev.getcoral.aurora.player.INTRO_SEGMENT_SOURCE"
    const val EXTRA_INTRO_HEAD = "dev.getcoral.aurora.player.INTRO_HEAD"
    const val EXTRA_INTRO_HEAD_LENGTH_MS = "dev.getcoral.aurora.player.INTRO_HEAD_LENGTH_MS"
    const val EXTRA_INTRO_COLLECT = "dev.getcoral.aurora.player.INTRO_COLLECT"
    const val EXTRA_FINGERPRINT = "dev.getcoral.aurora.player.FINGERPRINT"
    const val EXTRA_ONLINE_SUBTITLE_IDS = "dev.getcoral.aurora.player.ONLINE_SUBTITLE_IDS"
    const val EXTRA_ONLINE_SUBTITLE_LABELS = "dev.getcoral.aurora.player.ONLINE_SUBTITLE_LABELS"
    const val EXTRA_ONLINE_SUBTITLE_LANGUAGES = "dev.getcoral.aurora.player.ONLINE_SUBTITLE_LANGUAGES"

    private const val ARTWORK_FADE_MS = 400L

    // The web player's skips (seekBack / seekForward in MediaPlayerDialog).
    private const val SKIP_BACK_MS = 15_000L
    private const val SKIP_FORWARD_MS = 30_000L
    private const val CONTROLS_TIMEOUT_MS = 3_000 // CONTROLS_HIDE_DELAY_MS in the web player
    private const val AUTOPLAY_SECONDS = 10 // the web player's autoplay countdown
    private const val INTRO_CHECK_MS = 500L
    /** Seeks this soon after "Skip intro" correct it (INTRO_CORRECTION_SECONDS). */
    private const val INTRO_CORRECTION_MS = 20_000L
    /** The start of a file read for its chapters: mkvmerge puts them well within it. */
    private const val CHAPTER_HEAD_BYTES = 1024 * 1024
    /** Marks the subtitles fetched online among the stream's text tracks. */
    private const val ONLINE_SUBTITLE_ID = "aurora-online:"
  }

  /** Text in the web app's language; English when the web app sent none. */
  private class Labels(bundle: Bundle?) {
    private val values = bundle ?: Bundle()

    private fun get(key: String, fallback: String) = values.getString(key)?.takeIf { it.isNotBlank() } ?: fallback

    val nowPlaying = get("nowPlaying", "Now playing")
    val close = get("close", "Close player")
    val skipBack = get("skipBack", "−15s")
    val skipForward = get("skipForward", "+30s")
    val audioTrack = get("audioTrack", "Audio track")
    val subtitles = get("subtitles", "Subtitles")
    val subtitlesOff = get("subtitlesOff", "Off")
    val subtitlesOnline = get("subtitlesOnline", "Online (OpenSubtitles)")
    val subtitlesError = get("subtitlesError", "Failed to load subtitle")
    val nextEpisode = get("nextEpisode", "Next episode")
    val upNext = get("upNext", "Up next")
    val autoplayCancel = get("autoplayCancel", "Cancel autoplay")
    val skipIntro = get("skipIntro", "Skip intro")
    private val autoplayCountdown = get("autoplayCountdown", "Playing next in {count}s")
    private val trackNumber = get("trackNumber", "Track {number}")

    fun track(number: Int) = trackNumber.replace("{number}", number.toString())

    fun countdown(seconds: Int) = autoplayCountdown.replace("{count}", seconds.toString())
  }

  private enum class Picker {
    AUDIO,
    SUBTITLES,
  }

  private val itemId by lazy { intent.getStringExtra(EXTRA_ITEM_ID).orEmpty() }
  private val url by lazy { intent.getStringExtra(EXTRA_URL).orEmpty() }
  private val startPositionMs by lazy { intent.getLongExtra(EXTRA_POSITION_MS, 0L) }
  private val knownDurationMs by lazy { intent.getLongExtra(EXTRA_DURATION_MS, 0L) }
  private val format by lazy { intent.getStringExtra(EXTRA_FORMAT).orEmpty() }
  private val fallbackUrl by lazy { intent.getStringExtra(EXTRA_FALLBACK_URL).orEmpty() }
  private val userAgent by lazy { intent.getStringExtra(EXTRA_USER_AGENT).orEmpty() }
  private val artworkUrl by lazy { intent.getStringExtra(EXTRA_ARTWORK_URL).orEmpty() }
  private val live by lazy { intent.getBooleanExtra(EXTRA_LIVE, false) }
  private val nextTitle by lazy { intent.getStringExtra(EXTRA_NEXT_TITLE).orEmpty() }
  private val hasNext get() = !live && nextTitle.isNotBlank()
  private val introLengthMs by lazy { intent.getLongExtra(EXTRA_INTRO_LENGTH_MS, 0L) }
  private val introFromMs by lazy { intent.getLongExtra(EXTRA_INTRO_FROM_MS, 0L) }
  private val introUntilMs by lazy { intent.getLongExtra(EXTRA_INTRO_UNTIL_MS, 0L) }
  /** The season's intro sound to listen for, and how long that intro is. */
  private val introHead by lazy {
    intent.getIntArrayExtra(EXTRA_INTRO_HEAD)?.takeIf { it.isNotEmpty() && !live }
  }
  private val introHeadLengthMs by lazy { intent.getLongExtra(EXTRA_INTRO_HEAD_LENGTH_MS, 0L) }
  /** Whether the web app wants this episode's opening fingerprinted. */
  private val collectFingerprint by lazy { !live && intent.getBooleanExtra(EXTRA_INTRO_COLLECT, false) }
  private val onlineSubtitles by lazy {
    val ids = intent.getStringArrayExtra(EXTRA_ONLINE_SUBTITLE_IDS).orEmpty()
    val labels = intent.getStringArrayExtra(EXTRA_ONLINE_SUBTITLE_LABELS).orEmpty()
    val languages = intent.getStringArrayExtra(EXTRA_ONLINE_SUBTITLE_LANGUAGES).orEmpty()
    if (live) emptyList()
    else ids.mapIndexed { index, id -> OnlineSubtitle(id, labels.getOrElse(index) { id }, languages.getOrNull(index)) }
  }
  private val labels by lazy { Labels(intent.getBundleExtra(EXTRA_LABELS)) }
  private val displayLocale by lazy {
    intent.getStringExtra(EXTRA_LOCALE)?.takeIf { it.isNotBlank() }?.let(Locale::forLanguageTag)
        ?: Locale.getDefault()
  }

  private class OnlineSubtitle(val id: String, val label: String, val language: String?)

  /** Where the intro is, when known exactly, and from where: "database", "chapters", "fingerprint". */
  private class IntroSegment(val startMs: Long, val endMs: Long, val source: String)

  private var player: ExoPlayer? = null
  private val handler = Handler(Looper.getMainLooper())
  /** The stream playing now: the main URL, or the fallback once that failed. */
  private var currentUrl = ""
  private var currentFormat = ""
  /** Online subtitles fetched so far, added to the stream as text tracks. */
  private val loadedSubtitles = mutableListOf<MediaItem.SubtitleConfiguration>()
  /** An online subtitle to select once its track shows up. */
  private var pendingOnlineSubtitle: String? = null
  private var loadingOnlineSubtitle = false
  private var nextButton: View? = null
  private var introSkipButton: View? = null
  private lateinit var upNextView: View
  private lateinit var upNextCountdown: TextView
  private var countdownSeconds: Int? = null
  private var introSkipped = false
  /** Where "Skip intro" was pressed and where the viewer settled after it, in ms. */
  private var introStartMs = -1L
  private var introEndMs = -1L
  private var introSkippedAt = 0L
  private var exactIntro: IntroSegment? = null
  private var audioTap: IntroAudioTap? = null
  private var introDetector: IntroDetector? = null
  private lateinit var playerView: PlayerView
  private lateinit var pickerView: LinearLayout
  private lateinit var pickerTitle: TextView
  private lateinit var pickerList: LinearLayout
  private lateinit var pickerScroll: ScrollView
  private var timeView: TextView? = null
  private var audioButton: ImageButton? = null
  private var subtitlesButton: ImageButton? = null
  private var openPicker: Picker? = null
  private var usingFallback = false
  private var finishing = false
  /** Where the viewer was, kept for when the player is already released. */
  private var lastPositionMs = 0L
  /** The title's artwork, shown from the start until the film's first frame. */
  private var artworkView: ImageView? = null
  private var artworkLoader: ArtworkLoader? = null
  private var firstFrameShown = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    WindowInsetsControllerCompat(window, window.decorView).apply {
      hide(WindowInsetsCompat.Type.systemBars())
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    if (url.isBlank()) {
      finishWithResult(ended = false, error = "No stream to play")
      return
    }
    lastPositionMs = startPositionMs

    setContentView(R.layout.activity_tv_player)
    playerView = findViewById(R.id.aurora_player_view)
    pickerView = findViewById(R.id.aurora_picker)
    pickerTitle = findViewById(R.id.aurora_picker_title)
    pickerList = findViewById(R.id.aurora_picker_list)
    pickerScroll = findViewById(R.id.aurora_picker_scroll)
    setUpPlayerView()
    setUpEpisodeControls()
    setUpArtwork()

    onBackPressedDispatcher.addCallback(
        this,
        object : OnBackPressedCallback(true) {
          override fun handleOnBackPressed() {
            // Back closes a picker, then hides the controls, like the web player; then it leaves.
            when {
              countdownSeconds != null -> finishWithResult(ended = true)
              openPicker != null -> closePicker()
              playerView.isControllerFullyVisible -> playerView.hideController()
              else -> finishWithResult(ended = false)
            }
          }
        },
    )

    startPlayer()
  }

  private fun setUpPlayerView() {
    playerView.setBackgroundColor(Color.BLACK)
    playerView.controllerShowTimeoutMs = CONTROLS_TIMEOUT_MS
    playerView.controllerHideOnTouch = true
    playerView.keepScreenOn = true

    playerView
        .findViewById<ProgressBar>(androidx.media3.ui.R.id.exo_buffering)
        ?.indeterminateTintList =
        ColorStateList.valueOf(ContextCompat.getColor(this, R.color.aurora_accent))

    // Subtitles like the web player's cues: white Manrope with a soft shadow, no box.
    playerView.subtitleView?.apply {
      setStyle(
          CaptionStyleCompat(
              Color.WHITE,
              Color.TRANSPARENT,
              Color.TRANSPARENT,
              CaptionStyleCompat.EDGE_TYPE_DROP_SHADOW,
              Color.BLACK,
              ResourcesCompat.getFont(this@TvPlayerActivity, R.font.aurora_manrope_semibold),
          ))
      setFractionalTextSize(0.05f)
      setBottomPaddingFraction(0.1f)
    }

    findViewById<TextView>(R.id.aurora_eyebrow).text = labels.nowPlaying
    findViewById<TextView>(R.id.aurora_title).text = intent.getStringExtra(EXTRA_TITLE).orEmpty()
    findViewById<TextView>(R.id.aurora_subtitle).apply {
      val subtitle = intent.getStringExtra(EXTRA_SUBTITLE).orEmpty()
      text = subtitle
      visibility = if (subtitle.isBlank()) View.GONE else View.VISIBLE
    }
    findViewById<TextView>(R.id.aurora_skip_back_label).text = labels.skipBack
    findViewById<TextView>(R.id.aurora_skip_forward_label).text = labels.skipForward
    // Icon and label in one button, so not Media3's exo_rew / exo_ffwd (those must be images).
    findViewById<View>(R.id.aurora_skip_back).apply {
      contentDescription = labels.skipBack
      setOnClickListener { skip(-SKIP_BACK_MS) }
    }
    findViewById<View>(R.id.aurora_skip_forward).apply {
      contentDescription = labels.skipForward
      setOnClickListener { skip(SKIP_FORWARD_MS) }
    }
    findViewById<ImageButton>(R.id.aurora_close).apply {
      contentDescription = labels.close
      setOnClickListener { finishWithResult(ended = false) }
    }
    audioButton =
        findViewById<ImageButton>(R.id.aurora_audio).apply {
          contentDescription = labels.audioTrack
          setOnClickListener { togglePicker(Picker.AUDIO) }
        }
    subtitlesButton =
        findViewById<ImageButton>(R.id.aurora_subtitles).apply {
          contentDescription = labels.subtitles
          setOnClickListener { togglePicker(Picker.SUBTITLES) }
        }
    timeView = findViewById(R.id.aurora_time)
    if (live) {
      // Nothing to seek in a live channel: no time bar, time or skips.
      for (id in
          listOf(
              androidx.media3.ui.R.id.exo_progress,
              R.id.aurora_time,
              R.id.aurora_skip_back,
              R.id.aurora_skip_forward,
          )) {
        findViewById<View>(id)?.visibility = View.GONE
      }
    }

    val controller = playerView.findViewById<PlayerControlView>(androidx.media3.ui.R.id.exo_controller)
    controller?.setProgressUpdateListener { position, _ -> showTime(position) }
    findViewById<AuroraTimeBar>(androidx.media3.ui.R.id.exo_progress)
        .addListener(
            object : TimeBar.OnScrubListener {
              override fun onScrubStart(timeBar: TimeBar, position: Long) = showTime(position)

              override fun onScrubMove(timeBar: TimeBar, position: Long) = showTime(position)

              override fun onScrubStop(timeBar: TimeBar, position: Long, canceled: Boolean) =
                  showTime(position)
            })

    playerView.setControllerVisibilityListener(
        PlayerView.ControllerVisibilityListener { visibility ->
          if (visibility == View.VISIBLE) {
            showTime(player?.currentPosition ?: lastPositionMs)
            // Land on play/pause, as the web player's TV mode does, never on the close button
            // at the top (Android's first focusable): OK right away must not end the film.
            if (openPicker == null) {
              findViewById<View>(androidx.media3.ui.R.id.exo_play_pause)?.requestFocus()
            }
          } else if (openPicker != null) {
            closePicker()
          }
        })
  }

  // ---- Episodes: next episode, up next, skip intro ----

  private fun setUpEpisodeControls() {
    nextButton =
        findViewById<View>(R.id.aurora_next)?.apply {
          contentDescription = labels.nextEpisode
          visibility = if (hasNext) View.VISIBLE else View.GONE
          setOnClickListener { finishWithResult(ended = false, next = true) }
        }
    findViewById<TextView>(R.id.aurora_next_label)?.text = labels.nextEpisode

    introSkipButton =
        findViewById<View>(R.id.aurora_intro_skip).apply {
          contentDescription = labels.skipIntro
          setOnClickListener { skipIntro() }
        }
    findViewById<TextView>(R.id.aurora_intro_skip_label).text = labels.skipIntro

    upNextView = findViewById(R.id.aurora_up_next)
    upNextCountdown = findViewById(R.id.aurora_up_next_countdown)
    findViewById<TextView>(R.id.aurora_up_next_eyebrow).text = labels.upNext
    findViewById<TextView>(R.id.aurora_up_next_title).text = nextTitle
    findViewById<TextView>(R.id.aurora_up_next_subtitle).apply {
      val subtitle = intent.getStringExtra(EXTRA_NEXT_SUBTITLE).orEmpty()
      text = subtitle
      visibility = if (subtitle.isBlank()) View.GONE else View.VISIBLE
    }
    findViewById<TextView>(R.id.aurora_up_next_play_label).text = labels.nextEpisode
    findViewById<TextView>(R.id.aurora_up_next_cancel_label).text = labels.autoplayCancel
    findViewById<View>(R.id.aurora_up_next_play).apply {
      contentDescription = labels.nextEpisode
      setOnClickListener { finishWithResult(ended = true, next = true) }
    }
    findViewById<View>(R.id.aurora_up_next_cancel).apply {
      contentDescription = labels.autoplayCancel
      setOnClickListener { finishWithResult(ended = true) }
    }
  }

  /** The episode ended: count down to the next one, which the viewer can start or cancel. */
  private fun showUpNext() {
    if (countdownSeconds != null) return
    closePicker()
    playerView.hideController()
    playerView.useController = false
    introSkipButton?.visibility = View.GONE
    upNextView.visibility = View.VISIBLE
    findViewById<View>(R.id.aurora_up_next_play).requestFocus()
    countdownSeconds = AUTOPLAY_SECONDS
    tickCountdown()
  }

  private fun tickCountdown() {
    val seconds = countdownSeconds ?: return
    if (seconds <= 0) {
      finishWithResult(ended = true, next = true)
      return
    }
    upNextCountdown.text = labels.countdown(seconds)
    countdownSeconds = seconds - 1
    handler.postDelayed(::tickCountdown, 1_000L)
  }

  private val introCheck =
      object : Runnable {
        override fun run() {
          updateIntroSkip()
          handler.postDelayed(this, INTRO_CHECK_MS)
        }
      }

  /**
   * Where "Skip intro" shows: over the intro when it's known, nowhere while listening for it, else
   * the first minutes (the guess).
   */
  private fun introWindow(): LongRange? {
    exactIntro?.let { return it.startMs until maxOf(it.startMs + 1_000, it.endMs - 1_000) }
    if (introHead != null && audioTap?.active == true) return null
    return if (introLengthMs > 0) introFromMs until introUntilMs else null
  }

  /** Shows "Skip intro" over the intro (or in the first minutes of an episode), until it's used. */
  private fun updateIntroSkip() {
    val button = introSkipButton ?: return
    val position = player?.currentPosition ?: return
    val show =
        !introSkipped &&
            countdownSeconds == null &&
            openPicker == null &&
            introWindow()?.contains(position) == true
    if (show == (button.visibility == View.VISIBLE)) return
    if (show) {
      button.visibility = View.VISIBLE
      // With the controls away, OK on the remote skips right away.
      if (!playerView.isControllerFullyVisible && openPicker == null) button.requestFocus()
    } else {
      val hadFocus = button.hasFocus()
      button.visibility = View.GONE
      if (hadFocus) playerView.requestFocus()
    }
  }

  private fun skipIntro() {
    val player = player ?: return
    introSkipped = true
    val exact = exactIntro
    if (exact != null) {
      player.seekTo(exact.endMs)
    } else {
      introStartMs = player.currentPosition
      val target = introStartMs + introLengthMs
      val duration = durationMs()
      player.seekTo(if (duration > 0) minOf(target, duration) else target)
      // The intended jump, even where the episode ends sooner: a correction replaces it.
      introEndMs = target
      // Only seeks after this one are the viewer's corrections.
      introSkippedAt = SystemClock.elapsedRealtime()
    }
    updateIntroSkip()
    playerView.requestFocus()
    showTime(player.currentPosition)
  }

  /** Listening and chapters, for finding the intro (episodes only). */
  private fun setUpIntroDetection(): IntroAudioTap? {
    if (live) return null
    val start = intent.getLongExtra(EXTRA_INTRO_SEGMENT_START_MS, -1L)
    val end = intent.getLongExtra(EXTRA_INTRO_SEGMENT_END_MS, -1L)
    if (start >= 0 && end > start) exactIntro = IntroSegment(start, end, "database")
    if (introHead == null && !collectFingerprint) return null
    val detector =
        IntroDetector(introHead, collectFingerprint) { startMs ->
          handler.post {
            if (exactIntro == null && introHeadLengthMs > 0) {
              exactIntro = IntroSegment(startMs, startMs + introHeadLengthMs, "fingerprint")
              updateIntroSkip()
            }
          }
        }
    introDetector = detector
    return IntroAudioTap(detector::onFrame).also { audioTap = it }
  }

  /**
   * An intro chapter in the file's first bytes, when nothing better is known. True once the bytes
   * settle it (chapters found, or past where they would be).
   */
  private fun onFileHead(bytes: ByteArray, length: Int): Boolean {
    val head = runCatching { MatroskaChapters.read(bytes, length) }.getOrNull() ?: return true
    val intro = MatroskaChapters.intro(head.chapters)
    if (intro != null) {
      handler.post {
        if (exactIntro == null || exactIntro?.source == "fingerprint") {
          exactIntro = IntroSegment(intro.startMs, intro.endMs, "chapters")
          updateIntroSkip()
        }
      }
    }
    return head.complete
  }

  private fun startPlayer() {
    val tap = setUpIntroDetection()
    val http =
        DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(20_000)
            .setReadTimeoutMs(30_000)
            .apply { if (userAgent.isNotBlank()) setUserAgent(userAgent) }
    val player =
        ExoPlayer.Builder(this, auroraRenderers(this, tap))
            // DefaultDataSource: the stream over HTTP, online subtitles from their cached file. The
            // first bytes of an episode are kept for its chapters.
            .setMediaSourceFactory(
                DefaultMediaSourceFactory(this)
                    .setDataSourceFactory(
                        DefaultDataSource.Factory(this, http).let { files ->
                          if (live) files
                          else HeadCaptureDataSource.Factory(files, CHAPTER_HEAD_BYTES, ::onFileHead)
                        }))
            // Film audio: lets ExoPlayer hand Dolby streams to the TV or receiver as they are.
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                    .build(),
                /* handleAudioFocus= */ true,
            )
            .setHandleAudioBecomingNoisy(true)
            .setSeekBackIncrementMs(SKIP_BACK_MS)
            .setSeekForwardIncrementMs(SKIP_FORWARD_MS)
            .build()
    this.player = player
    // Audio in the viewer's language when the file has it. Subtitles the file marks as default or
    // forced show on their own, the rest only once the viewer picks them.
    player.trackSelectionParameters =
        player.trackSelectionParameters
            .buildUpon()
            .setPreferredAudioLanguage(displayLocale.language)
            .build()
    player.addListener(listener)
    playerView.player = player
    currentUrl = url
    currentFormat = format
    // A live stream starts at its live edge; a position would start it at the oldest segment.
    if (live) player.setMediaItem(mediaItem())
    else player.setMediaItem(mediaItem(), max(0L, startPositionMs))
    player.prepare()
    player.playWhenReady = true
    playerView.requestFocus()
    if (!live) handler.post(introCheck)
  }

  /**
   * The player tells HLS from a progressive file by the URL's extension. IPTV playlists don't always
   * have one, so say so when the web player knows.
   */
  private fun mediaItem(): MediaItem =
      MediaItem.Builder()
          .setUri(currentUrl)
          .apply { if (currentFormat == "hls") setMimeType(MimeTypes.APPLICATION_M3U8) }
          .setSubtitleConfigurations(loadedSubtitles.toList())
          .build()

  /**
   * The artwork goes right above PlayerView's shutter (the black that covers the video until its
   * first frame), so the buffering spinner, subtitles and controls stay on top of it. It fades in
   * once loaded, and out on the first frame; if the film is quicker, it never shows.
   */
  private fun setUpArtwork() {
    if (artworkUrl.isBlank()) return
    val shutter = playerView.findViewById<View>(androidx.media3.ui.R.id.exo_shutter) ?: return
    val parent = shutter.parent as? ViewGroup ?: return
    val view =
        ImageView(this).apply {
          scaleType = ImageView.ScaleType.FIT_CENTER
          alpha = 0f
          importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
    parent.addView(
        view,
        parent.indexOfChild(shutter) + 1,
        ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
    )
    artworkView = view
    artworkLoader =
        ArtworkLoader(userAgent).apply {
          load(artworkUrl) { bitmap ->
            if (firstFrameShown) return@load
            view.setImageBitmap(bitmap)
            view.animate().alpha(1f).setDuration(ARTWORK_FADE_MS).start()
          }
        }
  }

  private fun hideArtwork() {
    firstFrameShown = true
    artworkLoader?.cancel()
    val view = artworkView ?: return
    view.animate().cancel()
    view.animate()
        .alpha(0f)
        .setDuration(ARTWORK_FADE_MS)
        .withEndAction {
          view.visibility = View.GONE
          view.setImageDrawable(null)
        }
        .start()
  }

  private val listener =
      object : Player.Listener {
        override fun onRenderedFirstFrame() = hideArtwork()

        override fun onPlaybackStateChanged(playbackState: Int) {
          if (playbackState != Player.STATE_ENDED) return
          if (hasNext) showUpNext() else finishWithResult(ended = true)
        }

        override fun onTracksChanged(tracks: Tracks) {
          audioButton?.visibility = if (audioOptions().size > 1) View.VISIBLE else View.GONE
          subtitlesButton?.visibility =
              if (subtitleOptions().isNotEmpty() || onlineSubtitles.isNotEmpty()) View.VISIBLE
              else View.GONE
          pendingOnlineSubtitle?.let { id ->
            if (selectOnlineSubtitle(id)) pendingOnlineSubtitle = null
          }
          openPicker?.let { showPicker(it) }
        }

        override fun onPositionDiscontinuity(
            oldPosition: Player.PositionInfo,
            newPosition: Player.PositionInfo,
            reason: Int,
        ) {
          // The viewer correcting "Skip intro" (−15s, +30s, the time bar): where they settle is
          // where this series' intro ends.
          if (
              reason == Player.DISCONTINUITY_REASON_SEEK &&
                  introStartMs >= 0 &&
                  SystemClock.elapsedRealtime() - introSkippedAt < INTRO_CORRECTION_MS
          ) {
            introEndMs = newPosition.positionMs
          }
        }

        override fun onPlayerError(error: PlaybackException) {
          Log.e(TAG, "Playback failed", error)
          val player = player ?: return
          if (live && error.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW) {
            player.seekToDefaultPosition()
            player.prepare()
            return
          }
          if (!usingFallback && fallbackUrl.isNotBlank()) {
            usingFallback = true
            val position = player.currentPosition
            currentUrl = fallbackUrl
            currentFormat = ""
            if (live) player.setMediaItem(mediaItem())
            else player.setMediaItem(mediaItem(), position)
            player.prepare()
            player.play()
            return
          }
          finishWithResult(ended = false, error = error.errorCodeName)
        }
      }

  private fun skip(deltaMs: Long) {
    if (live) return
    val player = player ?: return
    if (deltaMs < 0) player.seekBack() else player.seekForward()
    showTime(player.currentPosition)
  }

  // ---- Time ----

  private fun showTime(positionMs: Long) {
    timeView?.text = "${formatTime(positionMs)} / ${formatTime(durationMs())}"
  }

  /** The web player's formatTime: 0:57, 12:05, 1:13:34. */
  private fun formatTime(ms: Long): String {
    val total = (ms.coerceAtLeast(0L) / 1000)
    val h = total / 3600
    val m = (total % 3600) / 60
    val s = total % 60
    return if (h > 0) String.format(Locale.ROOT, "%d:%02d:%02d", h, m, s)
    else String.format(Locale.ROOT, "%d:%02d", m, s)
  }

  // ---- Audio and subtitle pickers ----

  private class TrackOption(
      val label: String,
      val group: Tracks.Group?,
      val index: Int,
      val selected: Boolean,
  )

  private fun optionsOf(type: Int): List<TrackOption> {
    val groups = player?.currentTracks?.groups ?: return emptyList()
    val options = mutableListOf<TrackOption>()
    for (group in groups) {
      if (group.type != type) continue
      for (index in 0 until group.length) {
        if (!group.isTrackSupported(index)) continue
        // Online subtitles have their own section in the picker.
        if (isOnlineTrack(group.getTrackFormat(index))) continue
        options +=
            TrackOption(
                label = trackLabel(group.getTrackFormat(index), options.size + 1),
                group = group,
                index = index,
                selected = group.isTrackSelected(index),
            )
      }
    }
    return options
  }

  private fun audioOptions() = optionsOf(C.TRACK_TYPE_AUDIO)

  private fun isOnlineTrack(format: Format) = format.id?.contains(ONLINE_SUBTITLE_ID) == true

  /** The text track of an online subtitle fetched earlier, if the stream has it by now. */
  private fun onlineTrack(id: String): Pair<Tracks.Group, Int>? {
    val groups = player?.currentTracks?.groups ?: return null
    for (group in groups) {
      if (group.type != C.TRACK_TYPE_TEXT) continue
      for (index in 0 until group.length) {
        if (group.getTrackFormat(index).id?.contains("$ONLINE_SUBTITLE_ID$id") == true) {
          return group to index
        }
      }
    }
    return null
  }

  private fun selectOnlineSubtitle(id: String): Boolean {
    val (group, index) = onlineTrack(id) ?: return false
    updateTracks {
      it.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
          .setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, index))
    }
    return true
  }

  /**
   * Fetches an online subtitle through the web app, then adds it to the stream as a text track. The
   * player prepares the stream again for it, from where the viewer is.
   */
  private fun pickOnlineSubtitle(subtitle: OnlineSubtitle) {
    if (selectOnlineSubtitle(subtitle.id) || loadingOnlineSubtitle) return
    loadingOnlineSubtitle = true
    OnlineSubtitleBridge.fetch(subtitle.id) { content ->
      loadingOnlineSubtitle = false
      val player = player ?: return@fetch
      val file =
          content?.let {
            runCatching {
                  File(cacheDir, "aurora-subtitle-${subtitle.id.hashCode()}.vtt").apply {
                    writeText(it)
                  }
                }
                .getOrNull()
          }
      if (file == null) {
        Toast.makeText(this, labels.subtitlesError, Toast.LENGTH_SHORT).show()
        return@fetch
      }
      loadedSubtitles +=
          MediaItem.SubtitleConfiguration.Builder(Uri.fromFile(file))
              .setId("$ONLINE_SUBTITLE_ID${subtitle.id}")
              .setMimeType(MimeTypes.TEXT_VTT)
              .setLanguage(subtitle.language)
              .setLabel(subtitle.label)
              .build()
      pendingOnlineSubtitle = subtitle.id
      val position = player.currentPosition
      player.setMediaItem(mediaItem(), position)
      player.prepare()
    }
  }

  private fun subtitleOptions() = optionsOf(C.TRACK_TYPE_TEXT)

  /** Like trackLabel in src/lib/player/attach-stream.ts: "Dutch", "English (SDH)", or a number. */
  private fun trackLabel(format: Format, number: Int): String {
    val code = format.language?.takeIf { it.isNotBlank() && it != "und" && it != C.LANGUAGE_UNDETERMINED }
    val language =
        code?.let {
          Locale.forLanguageTag(it).getDisplayLanguage(displayLocale).takeIf { name ->
            name.isNotBlank() && !name.equals(it, ignoreCase = true)
          }
              ?: it.uppercase(Locale.ROOT)
        }?.replaceFirstChar { it.titlecase(displayLocale) }
    val title = format.label?.trim()?.takeIf { it.isNotEmpty() }
    return when {
      language != null && title != null && !title.contains(language, ignoreCase = true) ->
          "$language ($title)"
      language != null -> language
      title != null -> title
      else -> labels.track(number)
    }
  }

  private fun togglePicker(picker: Picker) {
    if (openPicker == picker) closePicker() else showPicker(picker)
  }

  private fun showPicker(picker: Picker) {
    val options = if (picker == Picker.AUDIO) audioOptions() else subtitleOptions()
    openPicker = picker
    updateIntroSkip()
    // Keep the controls up while a picker is open.
    playerView.controllerShowTimeoutMs = 0
    playerView.showController()

    pickerTitle.text = if (picker == Picker.AUDIO) labels.audioTrack else labels.subtitles
    pickerList.removeAllViews()
    val inflater = LayoutInflater.from(this)
    var focusTarget: View? = null

    fun addOption(label: String, selected: Boolean, onPick: () -> Unit) {
      val view =
          (inflater.inflate(R.layout.aurora_tv_player_option, pickerList, false) as TextView).apply {
            text = label
            isSelected = selected
            setOnClickListener {
              onPick()
              closePicker()
            }
          }
      pickerList.addView(view)
      if (selected || focusTarget == null) focusTarget = view
    }

    if (picker == Picker.SUBTITLES) {
      val off = player?.trackSelectionParameters?.disabledTrackTypes?.contains(C.TRACK_TYPE_TEXT) == true
      val onlineSelected =
          onlineSubtitles.any { subtitle ->
            onlineTrack(subtitle.id)?.let { (group, index) -> group.isTrackSelected(index) } == true
          }
      addOption(labels.subtitlesOff, off || (options.none { it.selected } && !onlineSelected)) {
        updateTracks { it.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true) }
      }
    }
    for (option in options) {
      addOption(option.label, option.selected) {
        val group = option.group ?: return@addOption
        val type = if (picker == Picker.AUDIO) C.TRACK_TYPE_AUDIO else C.TRACK_TYPE_TEXT
        updateTracks {
          it.setTrackTypeDisabled(type, false)
              .setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, option.index))
        }
      }
    }
    if (picker == Picker.SUBTITLES && onlineSubtitles.isNotEmpty()) {
      val section =
          inflater.inflate(R.layout.aurora_tv_player_section, pickerList, false) as TextView
      section.text = labels.subtitlesOnline
      pickerList.addView(section)
      for (subtitle in onlineSubtitles) {
        val selected = onlineTrack(subtitle.id)?.let { (group, index) -> group.isTrackSelected(index) } == true
        addOption(subtitle.label, selected) { pickOnlineSubtitle(subtitle) }
      }
    }

    pickerView.visibility = View.VISIBLE
    // Long lists (forty subtitle languages) scroll inside the picker instead of running off screen.
    pickerScroll.layoutParams =
        pickerScroll.layoutParams.apply {
          height =
              if (pickerList.childCount > 7) (resources.displayMetrics.heightPixels * 0.55f).toInt()
              else LinearLayout.LayoutParams.WRAP_CONTENT
        }
    // Focus the current choice once the picker is laid out, scrolled into view in a long list.
    focusTarget?.let { target ->
      pickerScroll.post {
        target.requestFocus()
        pickerScroll.scrollTo(0, max(0, target.top - target.height))
      }
    }
  }

  private fun updateTracks(
      change: (androidx.media3.common.TrackSelectionParameters.Builder) ->
          androidx.media3.common.TrackSelectionParameters.Builder
  ) {
    val player = player ?: return
    player.trackSelectionParameters = change(player.trackSelectionParameters.buildUpon()).build()
  }

  private fun closePicker() {
    val picker = openPicker ?: return
    openPicker = null
    updateIntroSkip()
    pickerView.visibility = View.GONE
    pickerList.removeAllViews()
    playerView.controllerShowTimeoutMs = CONTROLS_TIMEOUT_MS
    playerView.showController()
    (if (picker == Picker.AUDIO) audioButton else subtitlesButton)?.requestFocus()
  }

  // ---- Remote ----

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    // Any remote key brings the controls up first, so a stray press never seeks blind.
    // "Skip intro" has the focus while the controls are away: OK presses it.
    val skipFocused = introSkipButton?.let { it.visibility == View.VISIBLE && it.hasFocus() } == true
    if (
        event.action == KeyEvent.ACTION_DOWN &&
            ::playerView.isInitialized &&
            openPicker == null &&
            countdownSeconds == null &&
            !(skipFocused && isSelectKey(event.keyCode)) &&
            !playerView.isControllerFullyVisible &&
            isNavigationKey(event.keyCode)
    ) {
      playerView.showController()
      return true
    }
    return super.dispatchKeyEvent(event)
  }

  private fun isSelectKey(keyCode: Int) =
      keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_ENTER

  private fun isNavigationKey(keyCode: Int) =
      when (keyCode) {
        KeyEvent.KEYCODE_DPAD_UP,
        KeyEvent.KEYCODE_DPAD_DOWN,
        KeyEvent.KEYCODE_DPAD_LEFT,
        KeyEvent.KEYCODE_DPAD_RIGHT,
        KeyEvent.KEYCODE_DPAD_CENTER,
        KeyEvent.KEYCODE_ENTER -> true
        else -> false
      }

  override fun onStop() {
    super.onStop()
    // Home or another app: pause here, the viewer comes back to the same spot. A live channel
    // closes instead, so it doesn't hold the provider's only connection in the background.
    // An up next countdown stops too: the next episode must not start in the background.
    when {
      isChangingConfigurations -> player?.pause()
      live -> finishWithResult(ended = false)
      countdownSeconds != null -> finishWithResult(ended = true)
      else -> player?.pause()
    }
  }

  // ---- Leaving ----

  private fun positionMs(): Long {
    val player = player ?: return lastPositionMs
    lastPositionMs = player.currentPosition.coerceAtLeast(0L)
    return lastPositionMs
  }

  private fun durationMs(): Long = max(knownDurationMs, player?.duration?.takeIf { it > 0 } ?: 0L)

  private fun finishWithResult(ended: Boolean, error: String? = null, next: Boolean = false) {
    if (finishing) return
    finishing = true
    handler.removeCallbacksAndMessages(null)
    val position = if (ended) durationMs() else positionMs()
    val result =
        Intent().apply {
          putExtra(EXTRA_ITEM_ID, itemId)
          putExtra(EXTRA_POSITION_MS, position)
          putExtra(EXTRA_DURATION_MS, durationMs())
          putExtra(EXTRA_ENDED, ended)
          putExtra(EXTRA_NEXT, next && hasNext)
          putExtra(EXTRA_INTRO_START_MS, introStartMs)
          putExtra(EXTRA_INTRO_END_MS, introEndMs)
          exactIntro?.let {
            putExtra(EXTRA_INTRO_SEGMENT_START_MS, it.startMs)
            putExtra(EXTRA_INTRO_SEGMENT_END_MS, it.endMs)
            putExtra(EXTRA_INTRO_SEGMENT_SOURCE, it.source)
          }
          if (collectFingerprint) introDetector?.opening()?.let { putExtra(EXTRA_FINGERPRINT, it) }
          if (error != null) putExtra(EXTRA_ERROR, error)
        }
    setResult(RESULT_OK, result)
    releasePlayer()
    finish()
  }

  private fun releasePlayer() {
    val player = player ?: return
    lastPositionMs = player.currentPosition.coerceAtLeast(0L)
    player.removeListener(listener)
    player.release()
    this.player = null
    if (::playerView.isInitialized) playerView.player = null
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    artworkLoader?.cancel()
    releasePlayer()
    super.onDestroy()
  }
}
