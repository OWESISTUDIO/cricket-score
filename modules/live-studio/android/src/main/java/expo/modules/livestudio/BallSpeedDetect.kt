package expo.modules.livestudio

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer

/**
 * Motion samples out of a replay clip, for automatic ball-speed detection.
 *
 * The camera does not move — it sits on a tripod — so the background is stable and
 * frame differencing is a reliable motion signal. This sampler pulls frames out of
 * the clip with MediaExtractor + MediaCodec (MediaMetadataRetriever's exact-frame
 * call needs API 28 and the app's minSdk is 24), downscales each frame's luminance
 * to a coarse grid, and reports one sample per step: total motion, peak cell,
 * motion centroid and compactness. The detection itself lives in TypeScript
 * (src/engine/ballSpeedDetect.ts), where it is unit-tested — this file only
 * measures motion, it never decides a speed.
 *
 * A frame that cannot be decoded is skipped, never fatal: fewer samples just mean
 * lower confidence downstream, and a file with no video track returns an empty
 * series. Everything is released in finally; nothing here touches the live stream.
 */
object BallSpeedDetect {

  private const val TAG = "BallSpeedDetect"

  /** Grid the luminance is box-averaged down to (48 x 27 keeps a small ball visible). */
  private const val GRID_W = 48
  private const val GRID_H = 27

  /** Cells changing by more than this (0..1 luminance) count as moving. */
  private const val CELL_THRESHOLD = 0.09

  /** One decoded frame, ready to be compared with the previous one. */
  private class Frame(val ptsUs: Long, val grid: FloatArray)

  /**
   * Samples motion over the last [windowMs] of [path], every [stepMs]. Returns a JSON
   * string: {"samples":[{"t":ms,"total":0..1,"peak":0..1,"cx":0..1|null,"cy":0..1|null,
   * "compact":0..1}, ...]}. Times are ms from the start of the sampled window.
   * Throws on a missing file or a video track that cannot be opened at all.
   */
  fun sampleMotion(path: String, windowMs: Long = 3000, stepMs: Long = 100): String {
    require(windowMs in 1L..60_000L) { "motion window must be between 1 and 60000 ms" }
    require(stepMs in 1L..60_000L) { "motion step must be between 1 and 60000 ms" }
    require(File(path).exists()) { "replay clip not found" }
    val frames = decodeFrames(path, windowMs)
    if (frames.isEmpty()) return JSONObject().put("samples", JSONArray()).toString()
    val startUs = frames.first().ptsUs
    val samples = JSONArray()
    // Each sample compares the first frame at/after the sample time against the
    // last frame before it, so samples are one diff per step, never duplicated
    // and never compared against themselves.
    var refGrid: FloatArray? = null
    var nextSampleUs = startUs
    val endUs = startUs + windowMs * 1000
    for (frame in frames) {
      if (frame.ptsUs > endUs) break
      while (nextSampleUs <= frame.ptsUs && nextSampleUs <= endUs) {
        val ref = refGrid
        if (ref != null && ref !== frame.grid) {
          samples.put(sampleAt(frame.grid, ref, (nextSampleUs - startUs) / 1000))
        }
        refGrid = frame.grid
        nextSampleUs += stepMs * 1000
      }
      if (frame.ptsUs < nextSampleUs) refGrid = frame.grid
    }
    return JSONObject().put("samples", samples).toString()
  }

  private fun sampleAt(grid: FloatArray, prev: FloatArray, tMs: Long): JSONObject {
    var sum = 0f
    var peak = 0f
    var cxSum = 0f
    var cySum = 0f
    var activeWeight = 0f
    for (y in 0 until GRID_H) {
      for (x in 0 until GRID_W) {
        val i = y * GRID_W + x
        val d = kotlin.math.abs(grid[i] - prev[i])
        sum += d
        if (d > peak) peak = d
        if (d > CELL_THRESHOLD) {
          cxSum += d * x
          cySum += d * y
          activeWeight += d
        }
      }
    }
    val cells = GRID_W * GRID_H
    val total = (sum / cells).toDouble()
    val compact = if (sum > 0f) (peak / sum).toDouble() else 0.0
    val obj = JSONObject()
    obj.put("t", tMs)
    obj.put("total", total)
    obj.put("peak", peak.toDouble())
    if (activeWeight > 0f) {
      obj.put("cx", (cxSum / activeWeight / (GRID_W - 1)).toDouble())
      obj.put("cy", (cySum / activeWeight / (GRID_H - 1)).toDouble())
    } else {
      obj.put("cx", JSONObject.NULL)
      obj.put("cy", JSONObject.NULL)
    }
    obj.put("compact", compact)
    return obj
  }

  /** Decodes the video track over the last [windowMs] into coarse luminance grids. */
  private fun decodeFrames(path: String, windowMs: Long): List<Frame> {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(path)
    } catch (e: Exception) {
      extractor.release()
      throw IllegalArgumentException("cannot open replay clip", e)
    }
    var track = -1
    var format: MediaFormat? = null
    var durationUs = 0L
    for (i in 0 until extractor.trackCount) {
      val f = extractor.getTrackFormat(i)
      val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
      if (mime.startsWith("video/")) {
        track = i
        format = f
        durationUs = if (f.containsKey(MediaFormat.KEY_DURATION)) f.getLong(MediaFormat.KEY_DURATION) else 0L
        break
      }
    }
    if (track < 0 || format == null) {
      extractor.release()
      return emptyList()
    }
    val width = format.getInteger(MediaFormat.KEY_WIDTH)
    val height = format.getInteger(MediaFormat.KEY_HEIGHT)
    val mime = format.getString(MediaFormat.KEY_MIME)
    if (mime == null) {
      extractor.release()
      return emptyList()
    }
    val fromUs = maxOf(0L, durationUs - windowMs * 1000)
    val codec = try {
      MediaCodec.createDecoderByType(mime)
    } catch (e: Exception) {
      extractor.release()
      Log.w(TAG, "no video decoder for $mime", e)
      return emptyList()
    }
    val out = ArrayList<Frame>()
    // The decoder reports its output layout (row stride, colour format) when it
    // settles; YUV420 is what this app's encoder produces, anything else cannot
    // be measured and its frames are skipped.
    var stride = width
    var colorFormat = -1
    try {
      extractor.selectTrack(track)
      extractor.seekTo(fromUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      codec.configure(format, null, null, 0)
      codec.start()
      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var outputDone = false
      var guard = 0
      while (!outputDone && guard < 600) {
        guard++
        if (!inputDone) {
          val inIndex = codec.dequeueInputBuffer(10_000)
          if (inIndex >= 0) {
            val buffer = codec.getInputBuffer(inIndex)
            if (buffer == null) {
              codec.queueInputBuffer(inIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              val sampleSize = extractor.readSampleData(buffer, 0)
              if (sampleSize < 0) {
                codec.queueInputBuffer(inIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                inputDone = true
              } else {
                codec.queueInputBuffer(inIndex, 0, sampleSize, extractor.sampleTime, 0)
                extractor.advance()
              }
            }
          }
        }
        val outIndex = codec.dequeueOutputBuffer(info, 10_000)
        when {
          outIndex >= 0 -> {
            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
            if (info.size > 0) {
              val buffer = codec.getOutputBuffer(outIndex)
              if (buffer != null) {
                gridOf(buffer, info, width, height, stride, colorFormat)?.let { grid ->
                  if (info.presentationTimeUs >= fromUs) out.add(Frame(info.presentationTimeUs, grid))
                }
              }
            }
            codec.releaseOutputBuffer(outIndex, false)
          }
          outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
            val outFormat = codec.outputFormat
            stride = if (outFormat.containsKey(MediaFormat.KEY_STRIDE)) outFormat.getInteger(MediaFormat.KEY_STRIDE) else width
            colorFormat = if (outFormat.containsKey(MediaFormat.KEY_COLOR_FORMAT)) outFormat.getInteger(MediaFormat.KEY_COLOR_FORMAT) else -1
          }
          outIndex == MediaCodec.INFO_TRY_AGAIN_LATER -> {
            if (inputDone) outputDone = true
          }
        }
      }
    } catch (e: Exception) {
      Log.w(TAG, "frame sampling failed", e)
    } finally {
      try {
        codec.stop()
      } catch (_: Exception) {
      }
      codec.release()
      extractor.release()
    }
    return out
  }

  /**
   * Luminance grid of a decoded frame. Only YUV420 output is accepted — the Y plane
   * is the first width*height bytes in every YUV420 layout, rows [stride] apart —
   * anything else means the frame cannot be measured and is skipped.
   */
  private fun gridOf(buffer: ByteBuffer, info: MediaCodec.BufferInfo, width: Int, height: Int, stride: Int, colorFormat: Int): FloatArray? {
    val yuv420 = colorFormat == MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Planar ||
      colorFormat == MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420SemiPlanar ||
      colorFormat == MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible ||
      colorFormat == -1 // Not reported yet: the first frames of this app's own recordings are YUV420.
    if (!yuv420) return null
    val ySize = stride * height
    if (info.size < ySize || info.offset < 0) return null
    val grid = FloatArray(GRID_W * GRID_H)
    val src = buffer.duplicate()
    src.position(info.offset)
    src.limit(info.offset + ySize)
    val cellW = width.toFloat() / GRID_W
    val cellH = height.toFloat() / GRID_H
    // Box-average the Y plane down to the grid, one row at a time.
    val row = ByteArray(stride)
    for (gy in 0 until GRID_H) {
      val y0 = (gy * cellH).toInt().coerceIn(0, height - 1)
      val y1 = ((gy + 1) * cellH).toInt().coerceIn(y0 + 1, height)
      var acc = FloatArray(GRID_W)
      var rows = 0
      for (y in y0 until y1) {
        src.position(info.offset + y * stride)
        src.get(row, 0, stride)
        for (gx in 0 until GRID_W) {
          val x0 = (gx * cellW).toInt().coerceIn(0, width - 1)
          val x1 = ((gx + 1) * cellW).toInt().coerceIn(x0 + 1, width)
          var sum = 0
          for (x in x0 until x1) sum += row[x].toInt() and 0xFF
          acc[gx] += sum.toFloat() / ((x1 - x0) * 255f)
        }
        rows++
      }
      for (gx in 0 until GRID_W) grid[gy * GRID_W + gx] = if (rows > 0) acc[gx] / rows else 0f
    }
    return grid
  }
}
