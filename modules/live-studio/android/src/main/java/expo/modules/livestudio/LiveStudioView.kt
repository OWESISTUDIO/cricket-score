package expo.modules.livestudio

import android.animation.ValueAnimator
import android.content.Context
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.view.SurfaceHolder
import android.view.animation.LinearInterpolator
import com.pedro.common.ConnectChecker
import com.pedro.encoder.input.gl.render.filters.`object`.ImageObjectFilterRender
import com.pedro.encoder.input.video.CameraHelper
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
  private val onRecord by EventDispatcher<Map<String, Any?>>()

  /** Record the match (with the scoreboard) to the phone while live, for highlights and replays. */
  private var recordOn = true
  private var recordPath = ""

  fun setRecord(on: Boolean) {
    recordOn = on
    if (!on) stopRecording()
  }

  private fun startRecording() {
    if (!recordOn || camera.isRecording) return
    try {
      val dir = context.getExternalFilesDir(Environment.DIRECTORY_MOVIES) ?: context.filesDir
      dir.mkdirs()
      val path = java.io.File(dir, "match-${System.currentTimeMillis()}.mp4").absolutePath
      camera.startRecord(path)
      recordPath = path
      onRecord(mapOf("state" to "started", "path" to path, "at" to System.currentTimeMillis().toDouble()))
    } catch (e: Exception) {
      onRecord(mapOf("state" to "failed", "path" to "", "at" to System.currentTimeMillis().toDouble(), "message" to (e.message ?: "")))
    }
  }

  private fun stopRecording() {
    if (!camera.isRecording) return
    try {
      camera.stopRecord()
    } catch (_: Exception) {
    }
    onRecord(mapOf("state" to "stopped", "path" to recordPath, "at" to System.currentTimeMillis().toDouble()))
  }
  private val main = Handler(Looper.getMainLooper())

  private val glView = OpenGlView(context)
  private val destinations = arrayOf("youtube", "facebook")
  private val connected = BooleanArray(2)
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
  private var surfaceReady = false
  private var prepared = false

  init {
    // The studio screen never dims or locks by itself while it is open.
    keepScreenOn = true
    addView(glView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    camera = MultiCamera2(glView, arrayOf(checker(0), checker(1)), null, null, null)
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
    override fun onConnectionSuccess() {
      connected[index] = true
      emit("live", index, null)
    }
    override fun onConnectionFailed(reason: String) {
      connected[index] = false
      // Weak signal on the ground is normal: keep retrying while the scorer wants to be live.
      val client = camera.getStreamClient(MultiType.RTMP, index)
      if (wantLive && client.reTry(3000, reason)) emit("retrying", index, reason)
      else emit("failed", index, reason)
    }
    override fun onDisconnect() {
      connected[index] = false
      emit("stopped", index, null)
    }
    override fun onAuthError() = emit("failed", index, "Stream key ghalat hai")
    override fun onAuthSuccess() {}
  }

  private fun emit(state: String, index: Int, message: String?) {
    main.post {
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
    if (on) startLive() else stopLive()
  }

  private var quality = 1080
  private var size = Pair(1280, 720)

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
      if (micOn) camera.enableAudio() else camera.disableAudio()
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
        reportZoom()
      } catch (e: Exception) {
        emit("failed", 0, "Camera nahi badla: ${e.message}")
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
    back.paint(model, celebration, overlayBitmap)
    overlayFilter.setImage(back.bitmap)
    front = 1 - front
  }

  // ---- camera / stream lifecycle ---------------------------------------------------------------

  private fun prepare(): Boolean {
    if (prepared) return true
    val rotation = CameraHelper.getCameraOrientation(context)
    val upright = rotation == 90 || rotation == 270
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
    if (!prepared) emit("failed", 0, "Is phone par video encoder tayyar nahi hua")
    return prepared
  }

  private fun startPreview() {
    if (!surfaceReady || camera.isOnPreview) return
    if (!prepare()) return
    try {
      camera.startPreview(facing, size.first, size.second, CameraHelper.getCameraOrientation(context))
      attachOverlay()
      reportZoom()
      emit("preview", 0, null)
    } catch (e: Exception) {
      emit("failed", 0, "Camera nahi khula: ${e.message}")
    }
  }

  /** Puts the score overlay on whatever the camera is drawing into now. */
  private fun attachOverlay() {
    overlayFilter = ImageObjectFilterRender()
    // setFilter replaces every filter: re-attaching after a restart, a turn of the screen or a
    // screen-off/on used to add a second scoreboard (the old filter kept its old picture).
    camera.getGlInterface().setFilter(overlayFilter)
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
      emit("failed", 0, "Pehle Settings mein YouTube ya Facebook ki stream key daalein")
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
    stopRecording()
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
        emit("failed", 0, "Preview wapas nahi aaya: ${e.message}")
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
    if (camera.isOnPreview) camera.stopPreview()
  }

  fun release() {
    animator?.cancel()
    wantLive = false
    stopLive()
    if (camera.isOnPreview) camera.stopPreview()
  }
}

