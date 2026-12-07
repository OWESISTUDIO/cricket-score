package expo.modules.livestudio

import android.media.MediaCodec
import android.media.MediaFormat
import android.view.Surface
import android.view.SurfaceTexture
import java.io.DataInputStream
import java.io.IOException
import java.net.ServerSocket
import java.net.Socket
import java.nio.ByteBuffer
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The main phone's end of the second camera's feed: listens on the LAN for one
 * sender, decodes its H.264 into the Surface of a GL filter (so the picture can be
 * switched into the one stream to YouTube/Facebook without touching the RTMP
 * connections), and watches the link so a dead feed never leaves viewers with a
 * black or frozen picture.
 *
 * Everything decoder-related runs on the reader thread; the view only hands it a new
 * Surface (when the GL surface is recreated) and reads the callbacks. Callbacks run
 * on the reader thread — the view posts them to the main thread.
 *
 * Weak link, by design: the sender slows itself down and drops expendable frames
 * when the hotspot signal fades, so the picture goes soft instead of freezing. If
 * no frame arrives for 1.5 s the feed counts as lost and the caller must fall back
 * to Camera 1 (the receiver never draws anything itself — it only reports).
 */
class CameraFeedReceiver(
  private val callbacks: Callbacks,
) {
  interface Callbacks {
    /** A sender connected and the first header arrived (width, height, rotation). */
    fun onFeedConnected(width: Int, height: Int, rotation: Int)
    /** Every ~2 s while frames arrive: measured frames/s, kilobits/s, longest gap. */
    fun onFeedStats(fps: Int, kbps: Int, longestGapMs: Long)
    /** No frame for 1.5 s, or the sender went away: treat the feed as gone. */
    fun onFeedLost(message: String)
    /** Something unrecoverable about the listener itself (e.g. the port is taken). */
    fun onFeedError(message: String)
  }

  @Volatile
  var connected = false
    private set

  private var server: ServerSocket? = null
  private var client: Socket? = null
  private var acceptThread: Thread? = null
  private val running = AtomicBoolean(false)

  /** The Surface the decoder renders into; replaced when the GL surface is recreated. */
  @Volatile
  private var surface: Surface? = null

  @Volatile
  private var surfaceDirty = false

  private var decoder: MediaCodec? = null
  private var decoderConfigured = false
  private var sps: ByteArray? = null
  private var pps: ByteArray? = null
  private var feedWidth = 0
  private var feedHeight = 0
  private var feedRotation = 0

  private var lastPtsUs = 0L
  private var lastFrameAt = 0L
  private var framesInWindow = 0
  private var bytesInWindow = 0L
  private var windowStart = 0L
  private var longestGapMs = 0L

  /** The decoder renders into this Surface; a new one arrives when the GL surface is recreated. */
  fun attachSurface(surface: Surface?, texture: SurfaceTexture?) {
    this.surface = surface
    if (texture != null && feedWidth > 0 && feedHeight > 0) {
      // The texture's buffer is the feed's own size, not the stream's.
      try {
        texture.setDefaultBufferSize(feedWidth, feedHeight)
      } catch (_: Exception) {
      }
    }
    surfaceDirty = true
  }

  fun start(port: Int) {
    if (running.getAndSet(true)) return
    acceptThread = Thread({
      try {
        server = ServerSocket(port)
        while (running.get()) {
          val socket = try {
            server?.accept()
          } catch (_: IOException) {
            null
          } ?: break
          // One sender at a time: a new connection replaces a stale one.
          try {
            client?.close()
          } catch (_: Exception) {
          }
          client = socket
          readLoop(socket)
          if (!running.get()) break
        }
      } catch (e: IOException) {
        if (running.get()) callbacks.onFeedError("Could not listen for Camera 2: ${e.message ?: "port busy"}")
      } finally {
        running.set(false)
      }
    }, "camera-feed-accept").apply { isDaemon = true; start() }
  }

  fun stop() {
    running.set(false)
    try {
      client?.close()
    } catch (_: Exception) {
    }
    try {
      server?.close()
    } catch (_: Exception) {
    }
    acceptThread?.interrupt()
    releaseDecoder()
    connected = false
  }

  private fun releaseDecoder() {
    try {
      decoder?.stop()
    } catch (_: Exception) {
    }
    try {
      decoder?.release()
    } catch (_: Exception) {
    }
    decoder = null
    decoderConfigured = false
  }

  /** (Re)configures the decoder for the cached parameter sets and the current Surface. */
  private fun configureDecoder(): Boolean {
    val spsBytes = sps ?: return false
    val ppsBytes = pps ?: return false
    val target = surface ?: return false
    releaseDecoder()
    return try {
      val format = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, feedWidth, feedHeight)
      format.setByteBuffer("csd-0", ByteBuffer.wrap(spsBytes))
      format.setByteBuffer("csd-1", ByteBuffer.wrap(ppsBytes))
      val codec = MediaCodec.createDecoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
      codec.configure(format, target, null, 0)
      codec.start()
      decoder = codec
      decoderConfigured = true
      lastPtsUs = 0L
      true
    } catch (_: Exception) {
      decoder = null
      decoderConfigured = false
      false
    }
  }

  private fun markLost(message: String) {
    if (!connected) return
    connected = false
    releaseDecoder()
    callbacks.onFeedLost(message)
  }

  private fun readLoop(socket: Socket) {
    val input = try {
      // The read must wake up regularly: without a timeout a sender that stops
      // sending but holds the socket open would block the watchdog forever.
      socket.soTimeout = 500
      DataInputStream(socket.getInputStream())
    } catch (_: IOException) {
      return
    }
    lastFrameAt = 0L
    windowStart = System.currentTimeMillis()
    framesInWindow = 0
    bytesInWindow = 0L
    longestGapMs = 0L
    try {
      while (running.get() && !socket.isClosed) {
        // The GL surface was recreated: the decoder must render into the new one.
        if (surfaceDirty) {
          surfaceDirty = false
          if (decoderConfigured) {
            // A new Surface needs a fresh configure; the sender re-sends SPS/PPS
            // before every keyframe, so the picture is back within about a second.
            decoderConfigured = false
            releaseDecoder()
          }
        }
        // Watchdog: a feed that stops arriving is lost — the caller falls back.
        if (connected && lastFrameAt > 0 && System.currentTimeMillis() - lastFrameAt > 1500) {
          markLost("Camera 2 stopped sending")
          // Keep reading: the sender reconnects by itself, and the feed can come back.
        }
        val record = try {
          CameraFeedWire.readRecord(input)
        } catch (_: java.net.SocketTimeoutException) {
          continue
        } catch (_: IOException) {
          break
        } ?: break
        val (type, payload) = record
        if (type == CameraFeedWire.HEADER) {
          val header = CameraFeedWire.parseHeader(payload) ?: continue
          val (w, h, r) = header
          val changed = w != feedWidth || h != feedHeight || r != feedRotation
          feedWidth = w
          feedHeight = h
          feedRotation = r
          if (changed) {
            decoderConfigured = false
            releaseDecoder()
          }
          continue
        }
        if (type != CameraFeedWire.FRAME) continue
        if (payload.isEmpty()) continue
        val now = System.currentTimeMillis()
        if (lastFrameAt > 0) longestGapMs = maxOf(longestGapMs, now - lastFrameAt)
        lastFrameAt = now
        framesInWindow++
        bytesInWindow += payload.size
        val nalType = CameraFeedWire.nalType(payload)
        if (nalType == 7) sps = payload
        if (nalType == 8) pps = payload
        if (!connected) {
          // First frame after a loss (or the very first frame): the feed is back.
          connected = true
          callbacks.onFeedConnected(feedWidth, feedHeight, feedRotation)
        }
        if (!decoderConfigured) {
          if (!configureDecoder()) {
            // No parameter sets yet, or no Surface: hold the frame and wait.
            continue
          }
        }
        queueFrame(payload)
        val nowMs = System.currentTimeMillis()
        if (nowMs - windowStart >= 2000) {
          val seconds = (nowMs - windowStart) / 1000.0
          callbacks.onFeedStats(
            (framesInWindow / seconds).toInt(),
            ((bytesInWindow * 8) / seconds / 1000).toInt(),
            longestGapMs,
          )
          framesInWindow = 0
          bytesInWindow = 0L
          longestGapMs = 0L
          windowStart = nowMs
        }
      }
    } finally {
      try {
        socket.close()
      } catch (_: Exception) {
      }
      if (client === socket) client = null
      if (connected) markLost("Camera 2 disconnected")
    }
  }

  private fun queueFrame(nal: ByteArray) {
    val codec = decoder ?: return
    try {
      val inIndex = codec.dequeueInputBuffer(10_000)
      if (inIndex < 0) return
      val buffer = codec.getInputBuffer(inIndex) ?: return
      buffer.clear()
      if (buffer.remaining() < nal.size) return
      buffer.put(nal)
      val nowUs = System.nanoTime() / 1000
      val pts = maxOf(nowUs, lastPtsUs + 1000)
      lastPtsUs = pts
      codec.queueInputBuffer(inIndex, 0, nal.size, pts, 0)
      drainOutput(codec)
    } catch (_: Exception) {
      // A bad frame must not kill the feed: the next keyframe recovers it.
      try {
        decoderConfigured = false
        releaseDecoder()
      } catch (_: Exception) {
      }
    }
  }

  private fun drainOutput(codec: MediaCodec) {
    val info = MediaCodec.BufferInfo()
    while (true) {
      val outIndex = try {
        codec.dequeueOutputBuffer(info, 0)
      } catch (_: Exception) {
        return
      }
      if (outIndex < 0) return
      try {
        codec.releaseOutputBuffer(outIndex, true)
      } catch (_: Exception) {
        return
      }
    }
  }
}
