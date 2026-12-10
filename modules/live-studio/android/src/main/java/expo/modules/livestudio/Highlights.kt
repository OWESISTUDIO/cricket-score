package expo.modules.livestudio

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

/**
 * Cuts moments out of a recorded match and joins them into one video, without re-encoding:
 * each piece locks its start timestamp to the first video keyframe at/before startMs, drops
 * earlier audio samples so A/V stay aligned, enforces strictly monotonic PTS per track, and
 * advances outBase cleanly so players never freeze or skip.
 */
object Highlights {
  /** segments: [startMs, endMs] from the start of the recording, in order. Returns the output path. */
  fun make(input: String, segments: List<Pair<Long, Long>>, output: String): String = makeMany(listOf(Pair(input, segments)), output)

  /**
   * True when [path] is a finished recording an extractor can actually read video
   * from. A piece whose muxer is still writing — or never wrote, because its
   * encoder got no frames — leaves a file that exists but has no readable MP4
   * header, and opening it is what threw "Failed to instantiate extractor."
   */
  fun isReadable(path: String): Boolean {
    val file = File(path)
    if (!file.exists() || file.length() <= 0L) return false
    val ex = MediaExtractor()
    return try {
      ex.setDataSource(path)
      (0 until ex.trackCount).any {
        (ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME) ?: "").startsWith("video/")
      }
    } catch (e: Exception) {
      false
    } finally {
      ex.release()
    }
  }

  private fun integer(format: MediaFormat, key: String, fallback: Int = 0): Int =
    if (format.containsKey(key)) format.getInteger(key) else fallback

  private fun compatible(a: MediaFormat, b: MediaFormat): Boolean {
    if (a.getString(MediaFormat.KEY_MIME) != b.getString(MediaFormat.KEY_MIME)) return false
    val keys = listOf(MediaFormat.KEY_WIDTH, MediaFormat.KEY_HEIGHT, MediaFormat.KEY_SAMPLE_RATE, MediaFormat.KEY_CHANNEL_COUNT, MediaFormat.KEY_ROTATION)
    return keys.all { integer(a, it) == integer(b, it) } &&
      (0..2).all { a.getByteBuffer("csd-$it") == b.getByteBuffer("csd-$it") }
  }

  /**
   * Pieces from several recordings of the same match (same camera settings) joined in order into
   * one video. The tracks are set up from the first recording.
   */
  fun makeMany(parts: List<Pair<String, List<Pair<Long, Long>>>>, output: String): String {
    // Only files an extractor can actually open: a piece that is still being
    // finished (or never got frames) exists on disk but cannot be read, and one
    // such file used to kill the whole cut with the extractor's raw error. Its
    // moments are dropped; the rest of the cut still happens.
    val usable = parts.filter { it.second.isNotEmpty() && isReadable(it.first) }
    require(usable.isNotEmpty()) { "recording not found" }
    val muxer = MediaMuxer(output, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    var videoOut = -1
    var audioOut = -1
    val formats = HashMap<Int, MediaFormat>()
    var maxInput = 4 * 1024 * 1024
    var started = false
    var released = false
    var wrote = false
    try {
      run {
        val first = MediaExtractor()
        try {
          first.setDataSource(usable[0].first)
          for (i in 0 until first.trackCount) {
            val f = first.getTrackFormat(i)
            val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
            if (mime.startsWith("video/") && videoOut < 0) {
              videoOut = muxer.addTrack(f)
              formats[videoOut] = f
              muxer.setOrientationHint(integer(f, MediaFormat.KEY_ROTATION))
            }
            if (mime.startsWith("audio/") && audioOut < 0) {
              audioOut = muxer.addTrack(f)
              formats[audioOut] = f
            }
            if (f.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) maxInput = maxOf(maxInput, f.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
          }
        } finally {
          first.release()
        }
      }
      require(videoOut >= 0) { "no video in recording" }
      val buf = ByteBuffer.allocate(maxInput)
      val info = MediaCodec.BufferInfo()
      val frameDurationUs = 1_000_000L / integer(formats.getValue(videoOut), MediaFormat.KEY_FRAME_RATE, 30).coerceAtLeast(1)
      muxer.start()
      started = true
      var outBase = 0L
      val lastPts = HashMap<Int, Long>()
      for ((input, segments) in usable) {
        val ex = MediaExtractor()
        try {
          try {
            ex.setDataSource(input)
          } catch (e: Exception) {
            // Passed the readiness check but still will not open (it changed
            // underneath us): skip this file's moments, keep the rest.
            continue
          }
          val map = HashMap<Int, Int>()
          for (i in 0 until ex.trackCount) {
            val format = ex.getTrackFormat(i)
            val mime = format.getString(MediaFormat.KEY_MIME) ?: continue
            val dest = when {
              mime.startsWith("video/") -> videoOut
              mime.startsWith("audio/") && audioOut >= 0 -> audioOut
              else -> continue
            }
            if (map.containsValue(dest)) continue
            require(compatible(formats.getValue(dest), format)) { "Recordings use different video or audio settings" }
            map[i] = dest
            ex.selectTrack(i)
          }
          require(map.containsValue(videoOut)) { "Recording has no video track" }
          for ((startMs, endMs) in segments) {
            if (endMs <= startMs) continue
            val endUs = endMs * 1000
            ex.seekTo(maxOf(0L, startMs) * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
            var segStart = -1L
            var segDuration = -1L
            var videoDone = false
            var audioDone = !map.containsValue(audioOut)
            while (true) {
              val track = ex.sampleTrackIndex
              if (track < 0) break
              val t = ex.sampleTime
              if (t < 0) break
              val dst = map[track]
              if (dst != null) {
                val isVideo = dst == videoOut
                val isSync = (ex.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0
                // Lock segment start to the first video keyframe so audio/video start cleanly together.
                if (segStart < 0) {
                  if (isVideo && isSync) {
                    segStart = t
                  } else {
                    if (!ex.advance()) break
                    continue
                  }
                }
                if (t > endUs) {
                  if (isVideo) videoDone = true else audioDone = true
                  if (videoDone && audioDone) break
                  if (!ex.advance()) break
                  continue
                }
                val rel = (t - segStart).coerceAtLeast(0L)
                var pts = outBase + rel
                val prev = lastPts[dst]
                if (prev != null && pts <= prev) {
                  pts = prev + 1L
                }
                info.offset = 0
                info.size = ex.readSampleData(buf, 0)
                if (info.size < 0) break
                info.presentationTimeUs = pts
                info.flags = if (isSync) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0
                muxer.writeSampleData(dst, buf, info)
                lastPts[dst] = pts
                wrote = true
                segDuration = maxOf(segDuration, pts - outBase)
              }
              if (!ex.advance()) break
            }
            if (segDuration >= 0L) {
              outBase += segDuration + frameDurationUs
            }
          }
        } finally {
          ex.release()
        }
      }
      if (wrote) muxer.stop()
      muxer.release()
      released = true
      require(wrote) { "nothing in those moments" }
      return output
    } catch (e: Throwable) {
      if (!released) {
        try {
          if (started && wrote) muxer.stop()
        } catch (_: Exception) {
        }
        try {
          muxer.release()
        } catch (_: Exception) {
        }
      }
      File(output).delete()
      throw e
    }
  }
}
