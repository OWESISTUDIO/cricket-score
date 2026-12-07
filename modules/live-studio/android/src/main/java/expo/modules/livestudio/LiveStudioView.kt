package expo.modules.livestudio

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.view.Surface
import android.view.SurfaceHolder
import android.view.animation.LinearInterpolator
import com.pedro.common.ConnectChecker
import com.pedro.encoder.input.gl.render.filters.BrightnessFilterRender
import com.pedro.encoder.input.gl.render.filters.`object`.ImageObjectFilterRender
import com.pedro.encoder.input.gl.render.filters.`object`.SurfaceFilterRender
import com.pedro.encoder.input.video.CameraHelper
import com.pedro.library.base.recording.RecordController
import com.pedro.library.multiple.MultiCamera2
import com.pedro.library.multiple.MultiType
import com.pedro.library.view.OpenGlView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.json.JSONObject

/**
 * Camera preview + one encoder + two RTMP connections (YouTube, Facebook), with the scoreboard
 * burned into the picture. Controlled entirely by props from JS:
 *   urls       – [youtubeUrl, facebookUrl]; an empty entry is skipped
 *   streaming  – true to go live, false to stop
 *   facing     – "back" | "front"
 *   overlay    – JSON of the app's score model
 *   celebration– JSON {id,label,colour,sub,accent}; a new id plays the FOUR / SIX / WICKET sweep once
 * and reports back through onStatus.
 */
class LiveStudioView(context: Context, appContext: AppContext) : ExpoView(context, appContext), SurfaceHolder.Callback {
  private val onStatus by EventDispatcher<Map<String, Any?>>()
  private val onZoom by EventDispatcher<Map<String, Any?>>()
  private val onExposure by EventDispatcher<Map<String, Any?>>()
  private val onRecord by EventDispatcher<Map<String, Any?>>()

  private val onReplay by EventDispatcher<Map<String, Any?>>()
  private val onFeed by EventDispatcher<Map<String, Any?>>()

  /*
   * Recording: the match (with the scoreboard) goes to the phone while live, or on its own with
   * the Record button. It is written in pieces: asking for a replay closes the current piece (so
   * it can be read) and starts the next one at once.
   */
  private var recordOn = true
  private var recordOnly = false
  private var recordPath = ""
  private var recordStart = 0L
  /** The last finished piece, so a replay just after a new piece starts can reach back into it. */
  private var lastPiece: Triple<String, Long, Long>? = null
  private var replaySeconds = 0
  private var replayGeneration = 0
  private var restartAfterReplayCancel = false
  private var replaySlow = true
  private var replayFilter: SurfaceFilterRender? = null
  private var replayPlayer: MediaPlayer? = null

  fun setRecord(on: Boolean) {
    recordOn = on
    if (!on) stopRecording()
  }

  /** The Record button: record without going live. */
  fun setRecordOnly(on: Boolean) {
    recordOnly = on
    if (on) startRecording() else if (!wantLive) stopRecording()
  }

  private val recordListener = object : RecordController.Listener {
    override fun onStatusChange(status: RecordController.Status) {
      if (status == RecordController.Status.STOPPED) main.post { pieceClosed() }
    }
  }

  private fun startRecording() {
    if (!recordOn || camera.isRecording || !camera.isOnPreview) return
    // After a piece closed while not live, the library had shut the encoders: prepare them again.
    if (!camera.isStreaming && !prepare()) {
      onRecord(mapOf("state" to "failed", "path" to "", "at" to System.currentTimeMillis().toDouble(), "message" to "encoder"))
      return
    }
    try {
      val dir = context.getExternalFilesDir(Environment.DIRECTORY_MOVIES) ?: context.filesDir
      dir.mkdirs()
      val path = java.io.File(dir, "match-${System.currentTimeMillis()}.mp4").absolutePath
      camera.startRecord(path, recordListener)
      recordPath = path
      recordStart = System.currentTimeMillis()
      onRecord(mapOf("state" to "started", "path" to path, "at" to recordStart.toDouble()))
    } catch (e: Exception) {
      onRecord(mapOf("state" to "failed", "path" to "", "at" to System.currentTimeMillis().toDouble(), "message" to (e.message ?: "")))
    }
  }

  private fun stopRecording() {
    if (!camera.isRecording) return
    replaySeconds = 0
    try {
      camera.stopRecord()
    } catch (_: Exception) {
    }
  }

  /** A piece is written and closed: tell the app, and if a replay was asked, carry on with it. */
  private fun pieceClosed() {
    val path = recordPath
    val start = recordStart
    val end = System.currentTimeMillis()
    val prev = lastPiece
    if (prev != null && prev.first != path) previousPiece = prev
    lastPiece = Triple(path, start, end)
    // Not live: closing the recording also shut the video and audio encoders (RootEncoder's
    // stopRecord → stopStream). They must be prepared again before the next piece or a live,
    // which is why only the first replay used to play.
    if (!camera.isStreaming) prepared = false
    onRecord(mapOf("state" to "stopped", "path" to path, "at" to end.toDouble()))
    val seconds = replaySeconds
    replaySeconds = 0
    if (seconds > 0) {
      // The next piece starts as soon as the recorder lets go of the last one, then the cut.
      restartRecording(15)
      val generation = replayGeneration
      Thread { cutAndPlay(seconds, generation) }.start()
    } else if (restartAfterReplayCancel) {
      restartAfterReplayCancel = false
      if (recordOnly || wantLive) restartRecording(15)
    }
  }
  private var previousPiece: Triple<String, Long, Long>? = null

  private fun restartRecording(triesLeft: Int) {
    if (camera.isRecording) return
    startRecording()
    if (!camera.isRecording && triesLeft > 0) main.postDelayed({ restartRecording(triesLeft - 1) }, 200)
  }

  private var replayAsk = ""

  private var replayLabel = "REPLAY"
  private var replaySub = ""
  private var replayHow = ""
  private var replayColour = ""
  private var replayAccent = ""
  /** When the moment happened (ms); the replay ends just before it, so its graphic is not in it. */
  private var replayEndAt = 0L

  /** JSON {id, seconds, slow, endAt, label, colour, accent} from the app: replay a moment. */
  fun setReplayAsk(value: String) {
    if (value == replayAsk) return
    replayAsk = value
    if (value.isEmpty()) return
    val j = try {
      JSONObject(value)
    } catch (_: Exception) {
      return
    }
    // Skip: the person ends the replay early; the way out plays and the camera comes back.
    if (j.optBoolean("stop", false)) {
      val player = replayPlayer
      if (player == null) {
        if (replayBusy) {
          restartAfterReplayCancel = replaySeconds > 0
          replaySeconds = 0
          replayGeneration++
          stingerAnim?.cancel()
          momentAnim?.cancel()
          stinger = null
          moment = null
          endReplay()
        }
        return
      }
      try {
        player.pause()
      } catch (_: Exception) {
      }
      val kind = MomentTiming.kindOf(replayLabel, replayHow)
      if (kind != null) runMoment(kind, true) { endReplay() } else endReplay()
      return
    }
    val seconds = j.optInt("seconds", 10)
    replaySlow = j.optBoolean("slow", true)
    replayEndAt = j.optLong("endAt", 0L)
    replayLabel = j.optString("label", "REPLAY").ifBlank { "REPLAY" }
    replayColour = j.optString("colour", "")
    replayAccent = j.optString("accent", "")
    replaySub = j.optString("sub", "")
    replayHow = j.optString("how", "")
    if (replayPlayer != null || replayBusy) return
    if (!camera.isRecording) {
      onReplay(mapOf("state" to "failed", "message" to "Start recording (Live or Record) to show a replay."))
      return
    }
    // A sponsor ad never sits on top of a replay: end any showing ad now. Ending with notify
    // clears it in the scorer UI too, and the blank ad prop that follows clears lastAdVideoId,
    // so the same ad can be picked again once the replay ends. Nothing restarts it by itself.
    if (adVideoFilter != null || lastAdVideoId.isNotEmpty()) endAdVideo()
    replayBusy = true
    replayGeneration++
    onReplay(mapOf("state" to "preparing"))
    replaySeconds = seconds.coerceIn(3, 30)
    try {
      camera.stopRecord()
    } catch (e: Exception) {
      replaySeconds = 0
      replayBusy = false
      onReplay(mapOf("state" to "failed", "message" to (e.message ?: "")))
    }
  }
  private var replayBusy = false

  /** The replay window with every ad interval cut out. An interval still open when the replay
   *  is cut counts as running to the end of the window. */
  private fun withoutAds(start: Long, end: Long): List<Pair<Long, Long>> {
    var out = listOf(Pair(start, end))
    val intervals = synchronized(adIntervals) { adIntervals.toList() } +
      (if (adIntervalStart > 0) listOf(Pair(adIntervalStart, end)) else emptyList())
    for ((a, b) in intervals.sortedBy { it.first }) {
      val next = ArrayList<Pair<Long, Long>>()
      for ((s, e) in out) {
        if (b <= s || a >= e) {
          next.add(Pair(s, e))
          continue
        }
        if (a > s) next.add(Pair(s, a))
        if (b < e) next.add(Pair(b, e))
      }
      out = next
      if (out.isEmpty()) break
    }
    return out.filter { it.second - it.first > 300 }
  }

  private fun cutAndPlay(seconds: Int, generation: Int) {
    try {
      val piece = lastPiece ?: throw IllegalStateException("no recording")
      val end = if (replayEndAt in (piece.second - 60_000)..piece.third) replayEndAt - 400 else piece.third
      val start = end - seconds * 1000L
      // An ad showing live is baked into the recording, so the replay is cut around it;
      // if the whole moment was an ad, fail cleanly instead of showing one.
      val clean = withoutAds(start, end)
      if (clean.isEmpty()) throw IllegalStateException("That moment was covered by a sponsor ad")
      val parts = ArrayList<Pair<String, List<Pair<Long, Long>>>>()
      for (p in listOfNotNull(previousPiece, piece)) {
        val ranges = ArrayList<Pair<Long, Long>>()
        for ((cs, ce) in clean) {
          val a = maxOf(cs, p.second)
          val b = minOf(ce, p.third)
          if (b - a > 300) ranges.add(Pair(a - p.second, b - p.second))
        }
        if (ranges.isNotEmpty()) parts.add(Pair(p.first, ranges))
      }
      if (parts.isEmpty()) throw IllegalStateException("nothing recorded for that moment")
      val out = java.io.File(context.cacheDir, "replay-${System.currentTimeMillis()}.mp4").absolutePath
      Highlights.makeMany(parts, out)
      main.post {
        if (generation == replayGeneration) play(out, generation)
        else java.io.File(out).delete()
      }
    } catch (e: Exception) {
      main.post {
        if (generation != replayGeneration) return@post
        replayBusy = false
        onReplay(mapOf("state" to "failed", "message" to (e.message ?: "")))
      }
    }
  }

  /** Plays the replay over the camera picture (on screen, in the live and in the recording). */
  private fun play(path: String, generation: Int) {
    val atCover: () -> Unit = {
      if (generation == replayGeneration) startReplayVideo(path, generation)
      else java.io.File(path).delete()
    }
    val kind = MomentTiming.kindOf(replayLabel, replayHow)
    if (kind != null) runMoment(kind, false, atCover = atCover)
    else runStinger(replayLabel, "REPLAY", replayColour, replayAccent, atCover = atCover)
  }

  private fun startReplayVideo(path: String, generation: Int) {
    // A replay covers the picture: hide the second angle while it plays (it is
    // drawn at the same level), and bring it back when the replay ends.
    if (feedFilter?.alpha == 1f) {
      feedFilter?.alpha = 0f
      restoreFeedAfterReplay = true
    }
    try {
      val filter = SurfaceFilterRender(object : SurfaceFilterRender.SurfaceReadyCallback {
        override fun surfaceReady(texture: SurfaceTexture) {
        main.post {
          if (generation != replayGeneration) return@post
          try {
            val player = MediaPlayer()
            replayPlayer = player
            player.setSurface(Surface(texture))
            player.setDataSource(path)
            player.setVolume(0f, 0f)
            // At the end the wipe comes back, and the camera returns under it.
            player.setOnCompletionListener {
              val kind = MomentTiming.kindOf(replayLabel, replayHow)
              if (kind != null) runMoment(kind, true) { endReplay() }
              else runStinger(replayLabel, "", replayColour, replayAccent, atCover = { endReplay() })
            }
            player.setOnErrorListener { _, _, _ ->
              endReplay()
              true
            }
            player.prepare()
            if (replaySlow) player.playbackParams = PlaybackParams().setSpeed(0.5f)
            player.start()
            // The replay's own recorded sound goes into the stream the same way an ad's does,
            // except in slow motion: the picture runs at half speed and file audio at full speed
            // would finish early and out of sync, so slow replays stay silent as before.
            if (!replaySlow && fileAudio.start(path)) applyMic()
            // The clip path goes to JS with the event so the camera phone can run
            // automatic ball-speed detection on the delivery it just replayed.
            onReplay(mapOf("state" to "playing", "path" to path))
          } catch (e: Exception) {
            endReplay()
            onReplay(mapOf("state" to "failed", "message" to (e.message ?: "")))
          }
        }
        }
      })
      replayFilter = filter
      // Under the scoreboard filter, so the score (and the REPLAY tag) stay on top.
      camera.getGlInterface().addFilter(0, filter)
      filter.setScale(100f, 100f)
      filter.setPosition(0f, 0f)
    } catch (e: Exception) {
      endReplay()
      onReplay(mapOf("state" to "failed", "message" to (e.message ?: "")))
    }
  }

  private fun endReplay() {
    try {
      replayPlayer?.release()
    } catch (_: Exception) {
    }
    replayPlayer = null
    fileAudio.stop()
    applyMic()
    if (restoreFeedAfterReplay && feedAngle == 2 && feedConnected) feedFilter?.alpha = 1f
    restoreFeedAfterReplay = false
    replayFilter?.let {
      try {
        camera.getGlInterface().removeFilter(it)
      } catch (_: Exception) {
      }
    }
    replayFilter = null
    replayBusy = false
    onReplay(mapOf("state" to "ended"))
  }
  private var brightnessFilter = BrightnessFilterRender()
  private var brightnessOffset = 0f
  private val onAdVideo by EventDispatcher<Map<String, Any?>>()
  private var adVideoPlayer: MediaPlayer? = null
  private var adVideoFilter: SurfaceFilterRender? = null
  private var adBackdrop: ImageObjectFilterRender? = null
  private var adVideoGeneration = 0
  private var lastAdVideoId = ""
  /** A sponsor ad's or replay's own sound, decoded and fed into the stream (see FileAudioFeed). */
  private val fileAudio = FileAudioFeed()
  /** Wall-clock intervals (ms) when an ad video was showing live; replays cut from the recording skip these. */
  private val adIntervals = ArrayList<Pair<Long, Long>>()
  /** Written on the main thread, read when a replay is cut on a worker thread. */
  @Volatile
  private var adIntervalStart = -1L

  /* ---- second camera angle ---------------------------------------------------------------
   * The second phone sends its camera to this phone over the LAN (CameraFeedReceiver);
   * the decoded picture is drawn by a GL filter under the scoreboard, and switching
   * angles only flips that filter's alpha — the encoder and the RTMP connections
   * never stop, so viewers see one smooth stream. Sound always stays on this
   * phone's microphone. If the feed dies while it is live, the stream falls back
   * to this camera by itself: viewers never see a black or frozen picture.
   */
  private var feedReceiver: CameraFeedReceiver? = null
  private var feedFilter: SurfaceFilterRender? = null
  private var feedListenPort = 0
  private var feedAngle = 1
  private var feedConnected = false
  private var feedWidth = 0
  private var feedHeight = 0
  private var feedRotation = 0
  private var feedAngleAsk = ""
  private var pendingAngle2 = false
  private var restoreFeedAfterReplay = false
  private var lastFeedStatsAt = 0L

  /** "1|id" / "2|id" from the app: which camera angle is live (a new id applies it once). */
  fun setAngle(value: String) {
    if (value == feedAngleAsk) return
    feedAngleAsk = value
    val angle = value.substringBefore('|').toIntOrNull() ?: return
    if (angle != 1 && angle != 2) return
    if (angle == 2) {
      if (feedConnected) {
        applyFeedAngle(2)
      } else {
        // The feed is not here yet: remember the ask and switch when it arrives.
        pendingAngle2 = true
        onFeed(mapOf("state" to "failed", "angle" to 1, "message" to "Camera 2 is not connected yet"))
      }
      return
    }
    pendingAngle2 = false
    applyFeedAngle(1)
  }

  private fun applyFeedAngle(angle: Int) {
    feedAngle = angle
    feedFilter?.alpha = if (angle == 2 && feedConnected) 1f else 0f
    onFeed(mapOf("state" to "angle", "angle" to angle))
  }

  /** JSON {port}: listen on the LAN for the second camera's feed (main camera only). */
  fun setFeedListen(json: String) {
    val port = try {
      JSONObject(json).optInt("port", 0)
    } catch (_: Exception) {
      0
    }
    if (port == feedListenPort) return
    feedListenPort = port
    stopFeedReceiver()
    if (port <= 0) return
    val receiver = CameraFeedReceiver(object : CameraFeedReceiver.Callbacks {
      override fun onFeedConnected(width: Int, height: Int, rotation: Int) {
        main.post {
          feedWidth = width
          feedHeight = height
          feedRotation = rotation
          feedConnected = true
          fitFeed()
          if (pendingAngle2) {
            pendingAngle2 = false
            applyFeedAngle(2)
          }
          onFeed(mapOf("state" to "connected", "angle" to feedAngle))
        }
      }

      override fun onFeedStats(fps: Int, kbps: Int, longestGapMs: Long) {
        main.post {
          val now = System.currentTimeMillis()
          if (now - lastFeedStatsAt < 2000) return@post
          lastFeedStatsAt = now
          onFeed(mapOf("state" to "stats", "angle" to feedAngle, "fps" to fps, "kbps" to kbps, "gapMs" to longestGapMs))
        }
      }

      override fun onFeedLost(message: String) {
        main.post {
          feedConnected = false
          // The feed is gone while it is live: back to this camera at once.
          // Viewers see the main angle, never a black or frozen picture.
          if (feedAngle == 2) applyFeedAngle(1)
          feedFilter?.alpha = 0f
          onFeed(mapOf("state" to "lost", "angle" to 1, "message" to message))
        }
      }

      override fun onFeedError(message: String) {
        main.post { onFeed(mapOf("state" to "failed", "angle" to feedAngle, "message" to message)) }
      }
    })
    feedReceiver = receiver
    val filter = SurfaceFilterRender(object : SurfaceFilterRender.SurfaceReadyCallback {
      override fun surfaceReady(texture: SurfaceTexture) {
        main.post {
          try {
            receiver.attachSurface(Surface(texture), texture)
          } catch (_: Exception) {
          }
        }
      }
    })
    feedFilter = filter
    try {
      camera.getGlInterface().addFilter(0, filter)
      filter.setScale(100f, 100f)
      filter.setPosition(0f, 0f)
      filter.alpha = 0f
    } catch (_: Exception) {
      // The camera is not previewing yet: attachOverlay() adds the filter (and
      // its Surface) when the preview starts, so the feed still comes up.
    }
    receiver.start(port)
  }

  private fun stopFeedReceiver() {
    try {
      feedReceiver?.stop()
    } catch (_: Exception) {
    }
    feedReceiver = null
    feedFilter?.let {
      try {
        camera.getGlInterface().removeFilter(it)
      } catch (_: Exception) {
      }
    }
    feedFilter = null
    feedConnected = false
    pendingAngle2 = false
    if (feedAngle == 2) feedAngle = 1
  }

  /**
   * Fits the second picture into the stream frame, turned upright — the same
   * fit the sponsor ad video uses, with the feed's turned size. Both phones held
   * the same way round fill the frame exactly; anything else is cropped to fill.
   */
  private fun fitFeed() {
    val filter = feedFilter ?: return
    if (feedWidth <= 0 || feedHeight <= 0) return
    val rotated = feedRotation == 90 || feedRotation == 270
    val w = if (rotated) feedHeight else feedWidth
    val h = if (rotated) feedWidth else feedHeight
    val frameWidth = if (frameUpright) size.second else size.first
    val frameHeight = if (frameUpright) size.first else size.second
    val scale = maxOf(frameWidth.toFloat() / w, frameHeight.toFloat() / h)
    val scaleX = 100f * w * scale / frameWidth
    val scaleY = 100f * h * scale / frameHeight
    filter.setScale(scaleX, scaleY)
    filter.setPosition((100f - scaleX) / 2f, (100f - scaleY) / 2f)
    filter.rotation = feedRotation
    filter.alpha = if (feedAngle == 2 && feedConnected) 1f else 0f
  }

  private fun fitAdVideo(width: Int, height: Int) {
    if (width <= 0 || height <= 0) return
    val filter = adVideoFilter ?: return
    val frameWidth = if (frameUpright) size.second else size.first
    val frameHeight = if (frameUpright) size.first else size.second
    val scale = minOf(frameWidth.toFloat() / width, frameHeight.toFloat() / height)
    val scaleX = 100f * width * scale / frameWidth
    val scaleY = 100f * height * scale / frameHeight
    filter.setScale(scaleX, scaleY)
    filter.setPosition((100f - scaleX) / 2f, (100f - scaleY) / 2f)
    filter.alpha = 1f
  }

  private fun attachAdFilters(video: SurfaceFilterRender) {
    // Pixels outside the fitted video should be black instead of showing the camera.
    val matte = ImageObjectFilterRender()
    matte.setScale(100f, 100f)
    matte.setPosition(0f, 0f)
    matte.setImage(Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.BLACK) })
    adBackdrop = matte
    camera.getGlInterface().addFilter(1, matte)
    camera.getGlInterface().addFilter(2, video)
  }

  private fun startAdVideo(uri: String) {
    endAdVideo(notify = false)
    val generation = adVideoGeneration
    try {
      val path = uri.removePrefix("file://")
      val filter = SurfaceFilterRender(object : SurfaceFilterRender.SurfaceReadyCallback {
        override fun surfaceReady(texture: SurfaceTexture) {
          main.post {
            if (generation != adVideoGeneration) return@post
            try {
              val player = MediaPlayer()
              adVideoPlayer = player
              val surface = Surface(texture)
              player.setSurface(surface)
              surface.release()
              player.setDataSource(path)
              // The encoder is fed by the mic. Keep local playback from bleeding into it.
              player.setVolume(0f, 0f)
              player.setOnVideoSizeChangedListener { current, width, height ->
                if (current === adVideoPlayer) fitAdVideo(width, height)
              }
              player.setOnPreparedListener {
                if (player === adVideoPlayer) {
                  fitAdVideo(player.videoWidth, player.videoHeight)
                  player.start()
                  // The ad's own sound goes into the stream (not the phone speaker, which stays
                  // silent); a video-only ad simply has no sound, as before.
                  adIntervalStart = System.currentTimeMillis()
                  if (fileAudio.start(path)) applyMic()
                  onAdVideo(mapOf("state" to "playing"))
                }
              }
              player.setOnCompletionListener {
                if (player === adVideoPlayer) endAdVideo(notify = true)
              }
              player.setOnErrorListener { _, _, _ ->
                if (player === adVideoPlayer) {
                  endAdVideo(notify = false)
                  onAdVideo(mapOf("state" to "failed", "message" to "Could not play video ad"))
                }
                true
              }
              player.prepareAsync()
            } catch (e: Exception) {
              endAdVideo(notify = false)
              onAdVideo(mapOf("state" to "failed", "message" to (e.message ?: "")))
            }
          }
        }
      })
      filter.alpha = 0f
      adVideoFilter = filter
      attachAdFilters(filter)
    } catch (e: Exception) {
      endAdVideo(notify = false)
      onAdVideo(mapOf("state" to "failed", "message" to (e.message ?: "")))
    }
  }

  private fun endAdVideo(notify: Boolean = true) {
    adVideoGeneration++
    fileAudio.stop()
    if (adIntervalStart > 0) {
      synchronized(adIntervals) {
        adIntervals.add(Pair(adIntervalStart, System.currentTimeMillis()))
        // Replays reach back at most ~90 s; drop older history.
        val cutoff = System.currentTimeMillis() - 10 * 60 * 1000L
        adIntervals.removeAll { it.second < cutoff }
      }
      adIntervalStart = -1L
    }
    applyMic()
    try {
      adVideoPlayer?.release()
    } catch (_: Exception) {
    }
    adVideoPlayer = null
    adVideoFilter?.let {
      try {
        camera.getGlInterface().removeFilter(it)
      } catch (_: Exception) {
      }
    }
    adVideoFilter = null
    adBackdrop?.let {
      try {
        camera.getGlInterface().removeFilter(it)
      } catch (_: Exception) {
      }
    }
    adBackdrop = null
    if (notify) onAdVideo(mapOf("state" to "ended"))
  }

  fun setBrightness(level: Float) {
    // RootEncoder adds this offset to each color channel. Its neutral value is zero.
    brightnessOffset = (level - 1f).coerceIn(-0.5f, 0.5f)
    brightnessFilter.setBrightness(brightnessOffset)
  }

  private var exposureCompensation = 0
  private var exposureLocked = false
  private var focusAsk = ""

  fun setExposureCompensation(value: Int) {
    exposureCompensation = value
    applyExposure()
  }

  fun setExposureLock(locked: Boolean) {
    exposureLocked = locked
    applyExposure()
  }

  private fun applyExposure() {
    if (!camera.isOnPreview) return
    val min = camera.minExposure
    val max = camera.maxExposure
    if (!exposureLocked && camera.isExposureLockEnabled) camera.disableExposureLock()
    if (min < max && !camera.isExposureLockEnabled) {
      camera.exposure = exposureCompensation.coerceIn(min, max)
    }
    val locked = exposureLocked && (camera.isExposureLockEnabled || camera.enableExposureLock())
    onExposure(mapOf("min" to min, "max" to max, "locked" to locked))
  }

  private fun applyCameraControls() {
    try {
      if (!camera.enableVideoStabilization()) camera.enableOpticalVideoStabilization()
    } catch (_: Exception) {
      // Some cameras support neither stabilization mode.
    }
    applyExposure()
  }

  fun setFocusAt(value: String) {
    if (value.isBlank() || value == focusAsk) return
    focusAsk = value
    val coords = value.substringBefore('|').split(',')
    if (coords.size != 2) return
    val nx = coords[0].toFloatOrNull() ?: return
    val ny = coords[1].toFloatOrNull() ?: return
    if (glView.width <= 0 || glView.height <= 0) return
    try {
      val now = android.os.SystemClock.uptimeMillis()
      val ev = android.view.MotionEvent.obtain(
        now,
        now,
        android.view.MotionEvent.ACTION_DOWN,
        nx.coerceIn(0f, 1f) * glView.width,
        ny.coerceIn(0f, 1f) * glView.height,
        0,
      )
      camera.tapToFocus(glView, ev)
      ev.recycle()
    } catch (_: Exception) {
    }
  }

  fun setAdVideo(json: String) {
    if (json.isBlank()) {
      if (lastAdVideoId.isNotEmpty() || adVideoFilter != null) {
        lastAdVideoId = ""
        endAdVideo(notify = false)
      }
      return
    }
    val obj = try {
      JSONObject(json)
    } catch (_: Exception) {
      null
    } ?: return
    val id = obj.optString("id")
    val uri = obj.optString("uri")
    if (id.isBlank() || uri.isBlank() || id == lastAdVideoId) return
    // No ad on top of a replay: refuse, and tell the scorer UI so the pick clears and the
    // same ad can be chosen again once the replay ends. lastAdVideoId is left untouched.
    if (replayPlayer != null || replayBusy) {
      onAdVideo(mapOf("state" to "failed", "message" to "Replay is playing — the ad will not start now."))
      return
    }
    lastAdVideoId = id
    startAdVideo(uri)
  }

  private val main = Handler(Looper.getMainLooper())

  private val glView = OpenGlView(context)
  private val destinations = arrayOf("youtube", "facebook")
  private val connected = BooleanArray(2)
  private var connectedOnce = false
  private var showConnectionBreak = false
  private var resumeBreak = false
  private val endConnectionBreak = Runnable {
    if (wantLive && connected.any { it }) setConnectionBreak(false)
  }
  private val camera: MultiCamera2
  // A new GL surface (screen back on) needs its own filter, so this is replaced, not reused.
  private var overlayFilter = ImageObjectFilterRender()
  // Sized to the stream when the camera is prepared (upright phone → 720×1280).
  private var painters = arrayOf(ScorePainter(), ScorePainter())
  private var front = 0

  private var urls: List<String> = listOf("", "")
  private var wantLive = false
  private var facing = CameraHelper.Facing.BACK
  private var model: JSONObject? = null
  /** The scoreboard as the app drew it (any design); null falls back to the native painter. */
  private var overlayBitmap: android.graphics.Bitmap? = null
  private var celebration: Celebration? = null
  private var lastCelebrationId: String? = null
  private var animator: ValueAnimator? = null
  private var stinger: Stinger? = null
  private var moment: MomentFrame? = null
  private var momentAnim: ValueAnimator? = null
  private var stingerAnim: ValueAnimator? = null
  private var surfaceReady = false
  private var prepared = false

  init {
    // The studio screen never dims or locks by itself while it is open.
    keepScreenOn = true
    addView(glView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    camera = MultiCamera2(glView, arrayOf(checker(0), checker(1)), null, null, null)
    // A file's own sound (ad video, replay) reaches the stream through the mic path — see FileAudioFeed.
    camera.setCustomAudioEffect(fileAudio.effect)
    glView.holder.addCallback(this)
    // Two fingers on the picture zoom the camera (one finger is left to the app's buttons).
    glView.setOnTouchListener { _, e ->
      if (e.pointerCount > 1) {
        try {
          camera.setZoom(e)
          reportZoom()
        } catch (_: Exception) {
          // camera not ready yet
        }
        true
      } else {
        false
      }
    }
  }

  private fun reportZoom() {
    try {
      onZoom(mapOf("zoom" to camera.zoom.toDouble(), "max" to camera.zoomRange.upper.toDouble()))
    } catch (_: Exception) {
    }
  }

  private var zoomAsk = ""

  /** "level|id" from the app's 1x / 2x / 3x buttons; a new id applies the level once. */
  fun setZoomTo(value: String) {
    if (value == zoomAsk) return
    zoomAsk = value
    val level = value.substringBefore('|').toFloatOrNull() ?: return
    try {
      val r = camera.zoomRange
      camera.setZoom(level.coerceIn(r.lower, r.upper))
      reportZoom()
    } catch (_: Exception) {
    }
  }

  private fun checker(index: Int) = object : ConnectChecker {
    override fun onConnectionStarted(url: String) = emit("connecting", index, null)
    override fun onConnectionSuccess() = emit("live", index, null)
    override fun onConnectionFailed(reason: String) {
      // Weak signal on the ground is normal: keep retrying while the scorer wants to be live.
      val client = camera.getStreamClient(MultiType.RTMP, index)
      if (wantLive && client.reTry(3000, reason)) emit("retrying", index, reason)
      else emit("failed", index, reason)
    }
    override fun onDisconnect() = emit("stopped", index, null)
    override fun onAuthError() = emit("failed", index, "Stream key ghalat hai")
    override fun onAuthSuccess() {}
  }

  private fun emit(state: String, index: Int, message: String?) {
    main.post {
      if (wantLive) {
        when (state) {
          "live" -> {
            val wasOffline = connected.none { it }
            connected[index] = true
            connectedOnce = true
            if (wasOffline && showConnectionBreak) {
              main.removeCallbacks(endConnectionBreak)
              main.postDelayed(endConnectionBreak, 3000)
            }
          }
          "retrying", "stopped", "failed" -> {
            connected[index] = false
            if (connectedOnce && connected.none { it }) {
              main.removeCallbacks(endConnectionBreak)
              setConnectionBreak(true)
            }
          }
        }
      }
      onStatus(mapOf("state" to state, "destination" to destinations[index], "message" to message))
    }
  }

  // ---- props -------------------------------------------------------------------------------

  fun setUrls(list: List<String>) {
    urls = listOf(list.getOrElse(0) { "" }.trim(), list.getOrElse(1) { "" }.trim())
  }

  fun setStreaming(on: Boolean) {
    if (on == wantLive) return
    wantLive = on
    main.removeCallbacks(endConnectionBreak)
    if (on) {
      connectedOnce = false
      connected.fill(false)
      setConnectionBreak(resumeBreak)
      startLive()
    } else {
      if (!resumeBreak) setConnectionBreak(false)
      stopLive()
    }
  }

  fun setResumeBreak(on: Boolean) {
    if (resumeBreak == on) return
    resumeBreak = on
    if (!on || connected.none { it }) setConnectionBreak(on)
  }

  private fun setConnectionBreak(on: Boolean) {
    if (showConnectionBreak == on) return
    showConnectionBreak = on
    if (on && adVideoFilter != null) endAdVideo()
    repaint()
  }

  private var quality = 1080
  private var size = Pair(1280, 720)
  private var frameUpright = false

  /** 1080 or 720. Takes effect now if the camera is only previewing, else at the next start. */
  fun setQuality(value: Int) {
    if (value == quality) return
    quality = value
    restartPreview()
  }

  private var screenWay = ""

  /**
   * "portrait" or "landscape": the app sends it after the screen has turned, so the stream (and the
   * scoreboard) is prepared again the right way round and fills the screen.
   */
  fun setScreenWay(value: String) {
    if (value == screenWay) return
    val first = screenWay.isEmpty()
    screenWay = value
    if (!first) restartPreview()
  }

  private var micOn = true

  /** Phone microphone into the stream, or silence. */
  fun setMic(on: Boolean) {
    micOn = on
    applyMic()
  }

  private fun applyMic() {
    try {
      // The file-audio feed rides the mic path: its effect only runs while the mic is live,
      // so an ad or replay with sound keeps the mic un-muted, and the scorer's choice is
      // restored when it ends. The mic's own samples are replaced, never mixed in.
      if (micOn || fileAudio.isActive) camera.enableAudio() else camera.disableAudio()
    } catch (_: Exception) {
      // Audio not prepared yet; applied again once it is.
    }
  }

  /** Prepares again with the current size and way round; only while not streaming. */
  private fun restartPreview() {
    if (camera.isStreaming) return
    val was = camera.isOnPreview
    if (was) camera.stopPreview()
    prepared = false
    if (was && surfaceReady) startPreview()
  }

  fun setFacing(value: String) {
    val next = if (value == "front") CameraHelper.Facing.FRONT else CameraHelper.Facing.BACK
    if (next == facing) return
    facing = next
    if (camera.isOnPreview) {
      try {
        camera.switchCamera()
        applyCameraControls()
        reportZoom()
      } catch (e: Exception) {
        emit("failed", 0, "Camera did not switch: ${e.message}")
      }
    }
  }

  fun setOverlay(json: String?) {
    model = try {
      if (json.isNullOrBlank()) null else JSONObject(json)
    } catch (_: Exception) {
      null
    }
    repaint()
  }

  fun setOverlayImage(uri: String?) {
    overlayBitmap = try {
      if (uri.isNullOrBlank()) null else android.graphics.BitmapFactory.decodeFile(uri.removePrefix("file://"))
    } catch (_: Exception) {
      null
    }
    repaint()
  }

  private fun runStinger(label: String, sub: String, colour: String, accent: String, atCover: () -> Unit, atEnd: () -> Unit = {}) {
    stingerAnim?.cancel()
    var covered = false
    stingerAnim = ValueAnimator.ofFloat(0f, 1f).apply {
      duration = 1100
      interpolator = LinearInterpolator()
      addUpdateListener {
        val v = it.animatedValue as Float
        stinger = Stinger(label, sub, colour, accent, v)
        if (!covered && v >= 0.45f) {
          covered = true
          atCover()
        }
        repaint()
      }
      addListener(object : android.animation.AnimatorListenerAdapter() {
        override fun onAnimationEnd(animation: android.animation.Animator) {
          stinger = null
          repaint()
          atEnd()
        }
      })
      start()
    }
  }

  /** A SIX / FOUR / WICKET animation, in or out; calls back once when the screen is covered. */
  private fun runMoment(kind: String, out: Boolean, colourHex: String = replayColour, sub: String = replaySub, atCover: () -> Unit) {
    momentAnim?.cancel()
    val timing = MomentTiming.of(kind)
    val dur = timing[if (out) 2 else 0] * MomentTiming.SLOW
    val cover = timing[if (out) 3 else 1] * MomentTiming.SLOW
    val colour = try {
      android.graphics.Color.parseColor(colourHex)
    } catch (_: Exception) {
      when (kind) {
        "six" -> android.graphics.Color.rgb(106, 31, 176)
        "four" -> android.graphics.Color.rgb(13, 91, 181)
        else -> android.graphics.Color.rgb(176, 13, 35)
      }
    }
    var covered = false
    momentAnim = ValueAnimator.ofFloat(0f, dur).apply {
      duration = (dur * 1000).toLong()
      interpolator = LinearInterpolator()
      addUpdateListener {
        val v = it.animatedValue as Float
        moment = MomentFrame(kind, out, v / MomentTiming.SLOW, colour, if (out) "" else sub)
        if (!covered && v >= cover) {
          covered = true
          atCover()
        }
        repaint()
      }
      addListener(object : android.animation.AnimatorListenerAdapter() {
        override fun onAnimationEnd(animation: android.animation.Animator) {
          moment = null
          repaint()
          if (!covered) {
            covered = true
            atCover()
          }
        }
      })
      start()
    }
  }

  fun setCelebration(json: String?) {
    val c = try {
      if (json.isNullOrBlank()) null else JSONObject(json)
    } catch (_: Exception) {
      null
    } ?: return
    val id = c.optString("id")
    if (id.isBlank() || id == lastCelebrationId) return
    // The app only ever sends a moment that just happened (it starts empty when the studio
    // opens), so every new id plays — including the very first boundary of the session.
    lastCelebrationId = id
    val label = c.optString("label")
    val colour = c.optString("colour")
    val sub = c.optString("sub", "")
    val accent = c.optString("accent", "")
    val how = c.optString("how", "")
    // A six, four or wicket plays the broadcast moment (bat and ball, stumps, the rope) on the
    // live itself, the same one the replays open with; milestones keep the sweeping band.
    val kind = MomentTiming.kindOf(label, how)
    if (kind != null) {
      if (replayPlayer == null && !replayBusy) runMoment(kind, false, colour, sub) {}
      return
    }
    animator?.cancel()
    animator = ValueAnimator.ofFloat(0f, 1f).apply {
      duration = 2400
      interpolator = LinearInterpolator()
      addUpdateListener {
        celebration = Celebration(label, colour, sub, accent, it.animatedValue as Float)
        repaint()
      }
      addListener(object : android.animation.AnimatorListenerAdapter() {
        override fun onAnimationEnd(animation: android.animation.Animator) {
          celebration = null
          repaint()
        }
      })
      start()
    }
  }

  // ---- drawing -------------------------------------------------------------------------------

  /** Double-buffered: paint the hidden bitmap, hand it to the GL thread, swap. */
  private fun repaint() {
    val back = painters[1 - front]
    back.paint(model, celebration, overlayBitmap, stinger, moment, showConnectionBreak)
    overlayFilter.setImage(back.bitmap)
    front = 1 - front
  }

  // ---- camera / stream lifecycle ---------------------------------------------------------------

  private fun prepare(): Boolean {
    if (prepared) return true
    val rotation = CameraHelper.getCameraOrientation(context)
    val upright = rotation == 90 || rotation == 270
    frameUpright = upright
    // Full HD when asked and the phone's encoder takes it; otherwise HD.
    var hd = quality >= 1080
    var video = if (hd) camera.prepareVideo(1920, 1080, 30, 4_500_000, rotation) else false
    if (!video) {
      hd = false
      video = camera.prepareVideo(1280, 720, 30, 2_500_000, rotation)
    }
    size = if (hd) Pair(1920, 1080) else Pair(1280, 720)
    val k = if (hd) 1.5f else 1f
    painters = if (upright) arrayOf(ScorePainter(720, 1280, k), ScorePainter(720, 1280, k)) else arrayOf(ScorePainter(1280, 720, k), ScorePainter(1280, 720, k))
    prepared = video && camera.prepareAudio(128 * 1024, 44100, true)
    if (prepared) applyMic()
    // New painters start blank: draw the scoreboard into them again.
    if (prepared && camera.isOnPreview) repaint()
    if (!prepared) emit("failed", 0, "This phone could not start the video encoder")
    return prepared
  }

  private fun startPreview() {
    if (!surfaceReady || camera.isOnPreview) return
    if (!prepare()) return
    try {
      camera.startPreview(facing, size.first, size.second, CameraHelper.getCameraOrientation(context))
      applyCameraControls()
      attachOverlay()
      reportZoom()
      emit("preview", 0, null)
      if (recordOnly || wantLive) startRecording()
    } catch (e: Exception) {
      emit("failed", 0, "Camera did not open: ${e.message}")
    }
  }

  /** Puts the brightness filter and score overlay on whatever the camera is drawing into now. */
  private fun attachOverlay() {
    brightnessFilter = BrightnessFilterRender().apply { setBrightness(brightnessOffset) }
    overlayFilter = ImageObjectFilterRender()
    // setFilter replaces every filter: re-attaching after a restart, a turn of the screen or a
    // screen-off/on used to add a second scoreboard (the old filter kept its old picture).
    camera.getGlInterface().setFilter(brightnessFilter)
    camera.getGlInterface().addFilter(overlayFilter)
    adVideoFilter?.let { attachAdFilters(it) }
    replayFilter?.let { camera.getGlInterface().addFilter(1, it) }
    feedFilter?.let {
      camera.getGlInterface().addFilter(0, it)
      it.alpha = if (feedAngle == 2 && feedConnected) 1f else 0f
    }
    overlayFilter.setScale(100f, 100f)
    overlayFilter.setPosition(0f, 0f)
    repaint()
  }

  private fun startLive() {
    if (!camera.isOnPreview) startPreview()
    if (!prepare()) return
    val targets = urls.withIndex().filter { it.value.isNotBlank() }
    if (targets.isEmpty()) {
      wantLive = false
      emit("failed", 0, "Add a stream key for YouTube or Facebook in Settings first")
      return
    }
    LiveService.start(context)
    for ((i, url) in targets) {
      camera.getStreamClient(MultiType.RTMP, i).setReTries(1000)
      camera.startStream(MultiType.RTMP, i, url)
    }
    startRecording()
  }

  private fun stopLive() {
    if (!recordOnly) stopRecording()
    for (i in 0..1) {
      try {
        camera.stopStream(MultiType.RTMP, i)
      } catch (_: Exception) {
      }
      connected[i] = false
    }
    LiveService.stop(context)
  }

  override fun surfaceCreated(holder: SurfaceHolder) {}

  override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
    surfaceReady = true
    if (camera.isStreaming) {
      // Screen back on while live: show the picture again without touching the stream.
      try {
        camera.replaceView(glView)
        attachOverlay()
      } catch (e: Exception) {
        emit("failed", 0, "Preview did not come back: ${e.message}")
      }
      return
    }
    startPreview()
    // Back on screen while the live was meant to be on (it dropped in the background): carry on
    // to the same addresses, so YouTube / Facebook keep the same live instead of a new one.
    if (wantLive && !camera.isStreaming) startLive()
  }

  override fun surfaceDestroyed(holder: SurfaceHolder) {
    surfaceReady = false
    if (wantLive && camera.isStreaming) {
      // Screen off or app in the background while live: keep streaming off-screen.
      try {
        camera.replaceView(context)
        attachOverlay()
        return
      } catch (_: Exception) {
        // Could not move off-screen; fall through and stop cleanly.
      }
    }
    if (camera.isStreaming) stopLive()
    // Instant replay records while the camera is open: close that recording first, or the
    // camera could not be opened again on return (black screen). It starts again with the preview.
    stopRecording()
    if (camera.isOnPreview) camera.stopPreview()
    prepared = false
  }

  fun release() {
    replayGeneration++
    animator?.cancel()
    momentAnim?.cancel()
    stingerAnim?.cancel()
    endAdVideo(notify = false)
    fileAudio.stop()
    stopFeedReceiver()
    wantLive = false
    main.removeCallbacks(endConnectionBreak)
    stopLive()
    // The view is going away: stop the recording outright. stopLive() above only stops it
    // when record-only is off, so with recording on (the default) the recorder used to keep
    // running with no view — its piece never closed, so the last moments could never be cut
    // into highlights. stopRecording() is a no-op when nothing is recording.
    stopRecording()
    if (camera.isOnPreview) camera.stopPreview()
  }
}

