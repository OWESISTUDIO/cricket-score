package expo.modules.livestudio

import android.media.MediaCodec
import android.media.MediaFormat
import android.os.Handler
import android.os.Looper
import com.pedro.common.AudioCodec
import com.pedro.common.TimeUtils
import com.pedro.common.VideoCodec
import com.pedro.encoder.video.FormatVideoEncoder
import com.pedro.encoder.video.GetVideoData
import com.pedro.encoder.video.VideoEncoder
import com.pedro.library.base.recording.RecordController
import com.pedro.library.util.AndroidMuxerRecordController
import java.io.File
import java.nio.ByteBuffer

/**
 * The clean recording: a second MP4 written alongside the main recording for every
 * piece, holding ONLY the main camera's own picture — with the app's grade (the
 * Adjust panel) applied, but no scoreboard, no sponsor ads and no second-angle feed
 * baked in — plus the same microphone sound as the main recording, at the same
 * resolution, frame rate and bitrate. Replays and highlights are cut from these
 * pieces, so action that happened while an ad covered the live picture still
 * exists; in the main recording that span is the ad itself.
 *
 * How it is fed: a CleanTapFilter sits first in the GL chain and draws the graded
 * camera picture into this recorder's own VideoEncoder; the encoded frames and the
 * camera's mic audio (both handed over by TeeRecordController) are muxed by a
 * stock AndroidMuxerRecordController, one per piece.
 *
 * Failure honesty: a clean piece that cannot start records why in [takeStartFailure]
 * (the view reports it to the app at once), and one that dies mid-piece closes at
 * the failure point and reports through [onFailed]. Either way the main recording
 * is untouched, and replays / highlights simply fall back to the main pieces for
 * the span the clean recording missed.
 */
class CleanRecorder {
  /** The view turns these into onRecord events with kind "clean". */
  @Volatile
  var onPieceClosed: ((path: String, end: Long) -> Unit)? = null

  @Volatile
  var onFailed: ((message: String) -> Unit)? = null

  private data class Config(val width: Int, val height: Int, val fps: Int, val bitrate: Int, val rotation: Int)

  @Volatile
  private var config: Config? = null

  /** The encoder the tap filter draws the camera picture into; null between pieces. */
  @Volatile
  var activeEncoder: VideoEncoder? = null
    private set

  /** The tap filter encodes only while a clean piece is meant to be running. */
  @Volatile
  var tapArmed = false
    private set

  private val main = Handler(Looper.getMainLooper())

  private var muxer: AndroidMuxerRecordController? = null
  private var audioFormat: MediaFormat? = null
  private var videoCodec: VideoCodec = VideoCodec.H264
  private var audioCodec: AudioCodec = AudioCodec.AAC

  @Volatile
  private var activePath: String? = null

  @Volatile
  private var activeStart = 0L
  private var failed = false

  @Volatile
  private var startFailure: String? = null

  private val pieceLock = Object()
  private var lastPiece: Triple<String, Long, Long>? = null
  private var previousPiece: Triple<String, Long, Long>? = null

  /** The main recording's settings, so the clean one matches it. Called before every start. */
  fun configure(width: Int, height: Int, fps: Int, bitrate: Int, rotation: Int) {
    config = Config(width, height, fps, bitrate, rotation)
  }

  /** The clean file being written right now, or null when none is (never started, or failed). */
  fun currentPath(): String? = activePath

  /** A start failure the view has not reported yet; reporting it clears it. */
  fun takeStartFailure(): String? {
    val failure = startFailure
    startFailure = null
    return failure
  }

  // ---- driven by the tee record controller, on the camera's own threads -------------

  /** Starts the clean twin of the main piece at [mainPath]. Never throws: a failure is
   *  kept for [takeStartFailure] and the main recording carries on alone. */
  fun start(mainPath: String, tracks: RecordController.RecordTracks) {
    try {
      startInner(mainPath, tracks)
    } catch (e: Exception) {
      teardown()
      startFailure = e.message ?: "clean recording failed to start"
    }
  }

  private fun startInner(mainPath: String, tracks: RecordController.RecordTracks) {
    // Never two clean pieces at once: close a leftover before starting the next.
    if (activePath != null) stop()
    val cfg = config
    if (cfg == null) {
      startFailure = "clean recording was not configured"
      return
    }
    val cleanPath = cleanPathFor(mainPath)
    val m = AndroidMuxerRecordController()
    m.updateInfo(videoCodec, audioCodec)
    // The camera's audio format was handed over when its encoder started; a fresh
    // muxer per piece needs it again, the way the stock controller keeps it across pieces.
    audioFormat?.let { m.setAudioFormat(it) }
    val enc = VideoEncoder(videoData)
    // Own the resources before preparation, which may allocate a codec and then fail.
    muxer = m
    activeEncoder = enc
    if (!enc.prepareVideoEncoder(cfg.width, cfg.height, cfg.fps, cfg.bitrate, cfg.rotation, 2, FormatVideoEncoder.SURFACE, -1, -1)) {
      teardown()
      startFailure = "this phone could not start a second video encoder"
      return
    }
    m.setRequestKeyFrame {
      try {
        enc.requestKeyframe()
      } catch (_: Exception) {
      }
    }
    val listener = object : RecordController.Listener {
      override fun onStatusChange(status: RecordController.Status) {
        if (status == RecordController.Status.STOPPED) pieceClosed(cleanPath)
      }

      override fun onError(e: Exception?) {
        if (activePath == cleanPath) failPiece(e?.message ?: "clean recording write error")
      }
    }
    failed = false
    m.startRecord(cleanPath, listener, tracks)
    enc.start(TimeUtils.getCurrentTimeMicro())
    activePath = cleanPath
    activeStart = System.currentTimeMillis()
    tapArmed = true
  }

  /** Stops the clean piece; its file is finished by the muxer, which reports STOPPED. */
  fun stop() {
    tapArmed = false
    try {
      activeEncoder?.stop()
    } catch (_: Exception) {
    }
    activeEncoder = null
    try {
      muxer?.stopRecord()
    } catch (_: Exception) {
    }
    // The muxer reference is dropped in pieceClosed(), when its STOPPED arrives. If a
    // dead muxer never reports it, close the piece here so nothing waits on it forever.
    val path = activePath
    if (path != null) {
      main.postDelayed({
        if (activePath == path) pieceClosed(path)
      }, 1500)
    }
  }

  private fun teardown() {
    tapArmed = false
    try {
      activeEncoder?.stop()
    } catch (_: Exception) {
    }
    activeEncoder = null
    try {
      muxer?.stopRecord()
    } catch (_: Exception) {
    }
    muxer = null
  }

  /** The clean piece died mid-match (muxer error, or the tap filter's encode path broke):
   *  close it at the failure point and say so. Later spans fall back to the main recording. */
  fun failPiece(reason: String) {
    if (activePath == null || failed) return
    failed = true
    stop()
    onFailed?.invoke(reason)
  }

  fun recordAudio(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
    val m = muxer ?: return
    try {
      m.recordAudio(buffer, info)
    } catch (_: Exception) {
    }
  }

  fun setAudioFormat(format: MediaFormat) {
    audioFormat = format
    try {
      muxer?.setAudioFormat(format)
    } catch (_: Exception) {
    }
  }

  fun setVideoCodec(codec: VideoCodec) {
    videoCodec = codec
    try {
      muxer?.setVideoCodec(codec)
    } catch (_: Exception) {
    }
  }

  fun setAudioCodec(codec: AudioCodec) {
    audioCodec = codec
    try {
      muxer?.setAudioCodec(codec)
    } catch (_: Exception) {
    }
  }

  fun updateInfo(video: VideoCodec, audio: AudioCodec) {
    videoCodec = video
    audioCodec = audio
    try {
      muxer?.updateInfo(video, audio)
    } catch (_: Exception) {
    }
  }

  fun resetFormats() {
    // The camera calls this when its encoders stop; the stored audio format goes
    // with them. A fresh one arrives with the next encoder start, before any
    // new clean muxer has frames to write.
    audioFormat = null
    try {
      muxer?.resetFormats()
    } catch (_: Exception) {
    }
  }

  fun pause() {
    try {
      muxer?.pauseRecord()
    } catch (_: Exception) {
    }
  }

  fun resume() {
    try {
      muxer?.resumeRecord()
    } catch (_: Exception) {
    }
  }

  // ---- pieces, for the replay cutter -------------------------------------------------

  /**
   * The finished clean pieces, newest last — the same last-two window the main
   * recording offers replays. Waits up to [waitMs] for a piece that is still
   * closing (a replay asks just after the recorder stopped), then gives what it has.
   */
  fun closedPieces(waitMs: Long): List<Triple<String, Long, Long>> {
    val deadline = System.currentTimeMillis() + waitMs
    synchronized(pieceLock) {
      while (activePath != null) {
        val left = deadline - System.currentTimeMillis()
        if (left <= 0) break
        try {
          pieceLock.wait(left)
        } catch (_: InterruptedException) {
          break
        }
      }
      return listOfNotNull(previousPiece, lastPiece)
    }
  }

  private fun pieceClosed(path: String) {
    if (activePath != path) return
    val end = System.currentTimeMillis()
    synchronized(pieceLock) {
      val prev = lastPiece
      if (prev != null && prev.first != path) previousPiece = prev
      lastPiece = Triple(path, activeStart, end)
      activePath = null
      muxer = null
      pieceLock.notifyAll()
    }
    onPieceClosed?.invoke(path, end)
  }

  /** This piece's encoded video, from the tap filter's encoder into its muxer. */
  private val videoData = object : GetVideoData {
    override fun getVideoData(buffer: ByteBuffer, info: MediaCodec.BufferInfo) {
      try {
        muxer?.recordVideo(buffer, info)
      } catch (_: Exception) {
      }
    }

    override fun onVideoFormat(format: MediaFormat) {
      try {
        muxer?.setVideoFormat(format)
      } catch (_: Exception) {
      }
    }

    override fun onVideoInfo(sps: ByteBuffer, pps: ByteBuffer?, vps: ByteBuffer?) {
      // The muxer takes what it needs from onVideoFormat; nothing else uses the SPS/PPS.
    }
  }

  private fun cleanPathFor(mainPath: String): String {
    val file = File(mainPath)
    val base = file.name.removeSuffix(".mp4")
    return File(file.parentFile, "$base-clean.mp4").absolutePath
  }
}
