package expo.modules.livestudio

import android.content.Context
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import android.view.TextureView
import android.view.WindowManager
import java.io.DataOutputStream
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.util.ArrayDeque
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The second phone's end of the two-angle feed: its own camera, encoded to H.264
 * and sent over the local network to the main phone, which switches it into the one
 * stream to YouTube/Facebook.
 *
 * It owns the camera itself (plain Camera2, no RootEncoder): RootEncoder's camera
 * exposes no continuous frame callback to re-encode from, and a second Camera2
 * session on the same camera would fight the one the streaming view owns. So this
 * phone does not run the streaming view at all — it runs this sender, with its own
 * preview, and nothing else.
 *
 * Weak hotspot signal, by design: the sender watches its own send queue. When the
 * link cannot keep up it steps the bitrate down (4 → 2.5 → 1.5 → 0.8 → 0.5 Mbps)
 * and drops expendable frames, so the picture goes soft instead of freezing; when
 * the link recovers it steps back up. A keyframe (and the SPS/PPS before it) is
 * never dropped on purpose — the next keyframe, at most a second away, recovers any
 * glitch. If the socket breaks, it reconnects by itself every 2 s.
 *
 * No audio travels: the stream's sound always comes from the main phone's mic.
 * Callbacks run on worker threads; the view posts them to the main thread.
 */
class CameraFeedSender(
  private val context: Context,
  private val callbacks: Callbacks,
) {
  interface Callbacks {
    /** preview | connecting | sending | reconnecting | failed */
    fun onStatus(state: String, message: String?)
  }

  private val cameraThread = HandlerThread("camera-feed-camera").apply { start() }
  private val cameraHandler = Handler(cameraThread.looper)

  private var cameraManager: CameraManager? = null
  private var cameraDevice: CameraDevice? = null
  private var session: CameraCaptureSession? = null
  private var previewTexture: SurfaceTexture? = null
  private var previewSurface: Surface? = null
  private var sensorOrientation = 90
  private var feedWidth = 1280
  private var feedHeight = 720
  private var feedRotation = 90

  private var encoder: MediaCodec? = null
  private var encoderSurface: Surface? = null
  private var sps: ByteArray? = null
  private var pps: ByteArray? = null

  private val previewRunning = AtomicBoolean(false)
  private val sending = AtomicBoolean(false)
  private var sendThread: Thread? = null
  private var encodeThread: Thread? = null
  private var socket: Socket? = null

  /** Frames waiting to go out; guarded by its own monitor. */
  private val sendQueue = ArrayDeque<ByteArray>()
  private var queueDrops = 0L
  private var bitrateStep = 0
  private var lastAdaptAt = 0L
  private var lastDropAt = 0L

  companion object {
    private val BITRATE_STEPS_KBPS = intArrayOf(4000, 2500, 1500, 800, 500)
    private const val KEYFRAME_INTERVAL_S = 1
  }

  /** Opens the back camera and shows it in the view's TextureView. */
  fun startPreview(texture: SurfaceTexture) {
    previewTexture = texture
    cameraHandler.post {
      try {
        openCamera()
      } catch (e: Exception) {
        callbacks.onStatus("failed", "Camera did not open: ${e.message ?: "unknown"}")
      }
    }
  }

  /** Starts sending the camera to the main phone at `host:port`. */
  fun startSending(host: String, port: Int) {
    if (sending.getAndSet(true)) return
    callbacks.onStatus("connecting", null)
    sendThread = Thread({
      while (sending.get()) {
        try {
          streamTo(host, port)
        } catch (_: InterruptedException) {
          break
        } catch (_: Exception) {
          // The socket broke: try again in a moment, for as long as sending is on.
        }
        if (!sending.get()) break
        callbacks.onStatus("reconnecting", null)
        try {
          Thread.sleep(2000)
        } catch (_: InterruptedException) {
          break
        }
      }
    }, "camera-feed-send").apply { isDaemon = true; start() }
  }

  fun stopSending() {
    sending.set(false)
    try {
      socket?.close()
    } catch (_: Exception) {
    }
    sendThread?.interrupt()
    cameraHandler.post {
      stopEncoder()
      restartSession(previewOnly = true)
    }
  }

  fun stop() {
    sending.set(false)
    previewRunning.set(false)
    try {
      socket?.close()
    } catch (_: Exception) {
    }
    sendThread?.interrupt()
    encodeThread?.interrupt()
    try {
      cameraHandler.post {
        try {
          session?.close()
        } catch (_: Exception) {
        }
        try {
          cameraDevice?.close()
        } catch (_: Exception) {
        }
        stopEncoder()
        session = null
        cameraDevice = null
      }
    } catch (_: Exception) {
    }
    cameraThread.quitSafely()
  }

  // ---- camera ------------------------------------------------------------------------------

  private fun openCamera() {
    val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    cameraManager = manager
    val id = manager.cameraIdList.firstOrNull { camId ->
      manager.getCameraCharacteristics(camId).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
    } ?: manager.cameraIdList.firstOrNull() ?: throw IllegalStateException("no camera")
    val chars = manager.getCameraCharacteristics(id)
    sensorOrientation = chars.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90
    val map = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
    val sizes = map?.getOutputSizes(SurfaceTexture::class.java) ?: emptyArray()
    val chosen = sizes.firstOrNull { it.width == 1280 && it.height == 720 }
      ?: sizes.filter { it.width <= 1280 }.maxByOrNull { it.width * it.height }
      ?: sizes.firstOrNull()
    if (chosen != null) {
      feedWidth = chosen.width
      feedHeight = chosen.height
    }
    feedRotation = computeRotation()
    previewRunning.set(true)
    try {
      manager.openCamera(id, object : CameraDevice.StateCallback() {
        override fun onOpened(device: CameraDevice) {
          cameraDevice = device
          restartSession(previewOnly = true)
          callbacks.onStatus("preview", null)
        }

        override fun onDisconnected(device: CameraDevice) {
          try {
            device.close()
          } catch (_: Exception) {
          }
          cameraDevice = null
          callbacks.onStatus("failed", "Camera disconnected")
        }

        override fun onError(device: CameraDevice, error: Int) {
          try {
            device.close()
          } catch (_: Exception) {
          }
          cameraDevice = null
          callbacks.onStatus("failed", "Camera error $error")
        }
      }, cameraHandler)
    } catch (e: SecurityException) {
      throw IllegalStateException("camera permission: ${e.message}")
    }
  }

  /** Degrees clockwise to turn this camera's picture upright, for the stream header. */
  private fun computeRotation(): Int {
    val display = (context.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay
    val degrees = when (display.rotation) {
      android.view.Surface.ROTATION_0 -> 0
      android.view.Surface.ROTATION_90 -> 90
      android.view.Surface.ROTATION_180 -> 180
      else -> 270
    }
    // Back camera, the standard Android formula (Camera.CameraInfo.orientation):
    // sensor minus display rotation. Plus would be the front camera's — with a
    // phone held in landscape it would turn the stream picture upside down.
    return (sensorOrientation - degrees + 360) % 360
  }

  private fun restartSession(previewOnly: Boolean) {
    val device = cameraDevice ?: return
    val texture = previewTexture ?: return
    try {
      session?.close()
    } catch (_: Exception) {
    }
    session = null
    try {
      texture.setDefaultBufferSize(feedWidth, feedHeight)
    } catch (_: Exception) {
    }
    val outputs = ArrayList<Surface>()
    previewSurface?.release()
    previewSurface = Surface(texture)
    outputs.add(previewSurface!!)
    if (!previewOnly) {
      startEncoder()
      encoderSurface?.let { outputs.add(it) }
    }
    try {
      device.createCaptureSession(outputs, object : CameraCaptureSession.StateCallback() {
        override fun onConfigured(captureSession: CameraCaptureSession) {
          session = captureSession
          try {
            val request = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD).apply {
              addTarget(previewSurface!!)
              if (!previewOnly) encoderSurface?.let { addTarget(it) }
              set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
            }.build()
            captureSession.setRepeatingRequest(request, null, cameraHandler)
          } catch (_: Exception) {
            callbacks.onStatus("failed", "Could not start the camera")
          }
        }

        override fun onConfigureFailed(captureSession: CameraCaptureSession) {
          callbacks.onStatus("failed", "Could not start the camera")
        }
      }, cameraHandler)
    } catch (_: Exception) {
      callbacks.onStatus("failed", "Could not start the camera")
    }
  }

  // ---- encoder + socket ----------------------------------------------------------------------

  private fun stopEncoder() {
    try {
      encoder?.stop()
    } catch (_: Exception) {
    }
    try {
      encoder?.release()
    } catch (_: Exception) {
    }
    encoder = null
    try {
      encoderSurface?.release()
    } catch (_: Exception) {
    }
    encoderSurface = null
  }

  private fun startEncoder() {
    stopEncoder()
    bitrateStep = 0
    val format = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, feedWidth, feedHeight)
    format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
    format.setInteger(MediaFormat.KEY_BIT_RATE, BITRATE_STEPS_KBPS[0] * 1000)
    format.setInteger(MediaFormat.KEY_FRAME_RATE, 30)
    format.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, KEYFRAME_INTERVAL_S)
    val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
    codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
    encoderSurface = codec.createInputSurface()
    codec.start()
    encoder = codec
    encodeThread = Thread({ drainEncoder() }, "camera-feed-encode").apply { isDaemon = true; start() }
  }

  private fun drainEncoder() {
    val codec = encoder ?: return
    val info = MediaCodec.BufferInfo()
    while (sending.get()) {
      val index = try {
        codec.dequeueOutputBuffer(info, 100_000)
      } catch (_: Exception) {
        return
      }
      if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        val format = codec.outputFormat
        val csd0 = format.getByteBuffer("csd-0")
        val csd1 = format.getByteBuffer("csd-1")
        if (csd0 != null) sps = ByteArray(csd0.remaining()).also { csd0.get(it) }
        if (csd1 != null) pps = ByteArray(csd1.remaining()).also { csd1.get(it) }
        continue
      }
      if (index < 0) continue
      try {
        val buffer = codec.getOutputBuffer(index) ?: continue
        val bytes = ByteArray(info.size)
        buffer.position(info.offset)
        buffer.limit(info.offset + info.size)
        buffer.get(bytes)
        val isKey = info.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME != 0
        val isConfig = info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0
        if (!isConfig) {
          if (isKey) {
            // The decoder can start (or recover) at any keyframe: parameter sets first.
            sps?.let { enqueue(it, keep = true) }
            pps?.let { enqueue(it, keep = true) }
          }
          enqueue(bytes, keep = isKey)
        }
      } finally {
        try {
          codec.releaseOutputBuffer(index, false)
        } catch (_: Exception) {
        }
      }
    }
  }

  /** Queues a frame to send; when the link cannot keep up, expendable frames go first. */
  private fun enqueue(frame: ByteArray, keep: Boolean) {
    synchronized(sendQueue) {
      if (sendQueue.size >= 90) {
        // Full: drop the oldest expendable frame (never a keyframe or parameter set).
        val iterator = sendQueue.iterator()
        var dropped = false
        while (iterator.hasNext()) {
          val queued = iterator.next()
          val type = CameraFeedWire.nalType(queued)
          if (type != 5 && type != 7 && type != 8) {
            iterator.remove()
            dropped = true
            break
          }
        }
        if (!dropped && !keep) return
        if (!dropped && keep) {
          // Everything queued matters: drop the oldest anyway — a stall is worse.
          sendQueue.pollFirst()
        }
        queueDrops++
        lastDropAt = System.currentTimeMillis()
      }
      sendQueue.addLast(frame)
      (sendQueue as Object).notifyAll()
    }
  }

  private fun streamTo(host: String, port: Int) {
    val sock = Socket()
    socket = sock
    try {
      sock.tcpNoDelay = true
      sock.connect(InetSocketAddress(host, port), 5000)
      val out = DataOutputStream(sock.getOutputStream())
      // The header first, so the receiver knows the picture's size and rotation.
      CameraFeedWire.writeRecord(out, CameraFeedWire.HEADER, CameraFeedWire.headerJson(feedWidth, feedHeight, feedRotation))
      out.flush()
      // The encoder (re)starts with the session, so the first keyframe follows at once.
      cameraHandler.post { restartSession(previewOnly = false) }
      callbacks.onStatus("sending", null)
      lastAdaptAt = System.currentTimeMillis()
      val connectAt = System.currentTimeMillis()
      var framesSent = 0L
      while (sending.get() && !sock.isClosed) {
        // No frames at all shortly after connecting means the encoder never
        // started (e.g. the camera was not ready): reconnect instead of idling.
        if (framesSent == 0L && System.currentTimeMillis() - connectAt > 5000) {
          throw IOException("no frames from the camera")
        }
        val frame = synchronized(sendQueue) {
          while (sendQueue.isEmpty() && sending.get() && !sock.isClosed) {
            (sendQueue as Object).wait(500)
          }
          sendQueue.pollFirst()
        } ?: continue
        try {
          CameraFeedWire.writeRecord(out, CameraFeedWire.FRAME, frame)
          framesSent++
        } catch (e: IOException) {
          throw e
        }
        // Step the bitrate to what the link actually carries, with hysteresis.
        val now = System.currentTimeMillis()
        if (now - lastAdaptAt >= 2000) {
          val depth = synchronized(sendQueue) { sendQueue.size }
          val codec = encoder
          if (depth > 45 && bitrateStep < BITRATE_STEPS_KBPS.size - 1) {
            bitrateStep++
            codec?.setParameters(Bundle().apply { putInt(MediaCodec.PARAMETER_KEY_VIDEO_BITRATE, BITRATE_STEPS_KBPS[bitrateStep] * 1000) })
            synchronized(sendQueue) {
              // Shed the backlog at once; the next keyframe rebuilds the picture.
              val iterator = sendQueue.iterator()
              while (iterator.hasNext()) {
                val queued = iterator.next()
                val type = CameraFeedWire.nalType(queued)
                if (type != 5 && type != 7 && type != 8) iterator.remove()
              }
            }
          } else if (depth == 0 && bitrateStep > 0 && now - lastDropAt > 10_000) {
            bitrateStep--
            codec?.setParameters(Bundle().apply { putInt(MediaCodec.PARAMETER_KEY_VIDEO_BITRATE, BITRATE_STEPS_KBPS[bitrateStep] * 1000) })
          }
          lastAdaptAt = now
        }
      }
    } finally {
      try {
        sock.close()
      } catch (_: Exception) {
      }
      if (socket === sock) socket = null
      synchronized(sendQueue) { sendQueue.clear() }
    }
  }

  /**
   * The preview's upright transform for a TextureView of this size: rotate the
   * sensor's sideways picture upright, then scale to fill (cropping the overflow).
   * The picture arrives stretched to the view, so a quarter turn swaps its sides
   * and fill needs the larger of the two side ratios; no turn needs no scale.
   */
  fun previewTransform(viewWidth: Int, viewHeight: Int): Matrix {
    val matrix = Matrix()
    val degrees = feedRotation.toFloat()
    val viewAspect = viewWidth.toFloat() / viewHeight.toFloat()
    val scale = if (degrees == 90f || degrees == 270f) maxOf(viewAspect, 1f / viewAspect) else 1f
    matrix.postScale(scale, scale, viewWidth / 2f, viewHeight / 2f)
    matrix.postRotate(degrees, viewWidth / 2f, viewHeight / 2f)
    return matrix
  }
}
