package expo.modules.livestudio

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

/**
 * Cuts moments out of a recorded match and joins them into one video, without re-encoding:
 * each piece starts at the key frame just before it (so it plays cleanly), samples are copied
 * as they are, and times are shifted so the pieces follow one another.
 */
object Highlights {
  /** segments: [startMs, endMs] from the start of the recording, in order. Returns the output path. */
  fun make(input: String, segments: List<Pair<Long, Long>>, output: String): String = makeMany(listOf(Pair(input, segments)), output)

  /**
   * Pieces from several recordings of the same match (same camera settings) joined in order into
   * one video. The tracks are set up from the first recording.
   */
  fun makeMany(parts: List<Pair<String, List<Pair<Long, Long>>>>, output: String): String {
    val usable = parts.filter { File(it.first).exists() && it.second.isNotEmpty() }
    require(usable.isNotEmpty()) { "recording not found" }
    val muxer = MediaMuxer(output, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    var videoOut = -1
    var audioOut = -1
    var maxInput = 4 * 1024 * 1024
    run {
      val first = MediaExtractor()
      first.setDataSource(usable[0].first)
      for (i in 0 until first.trackCount) {
        val f = first.getTrackFormat(i)
        val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
        if (mime.startsWith("video/") && videoOut < 0) videoOut = muxer.addTrack(f)
        if (mime.startsWith("audio/") && audioOut < 0) audioOut = muxer.addTrack(f)
        if (f.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) maxInput = maxOf(maxInput, f.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
      }
      first.release()
    }
    require(videoOut >= 0) { "no video in recording" }
    muxer.start()
    val buf = ByteBuffer.allocate(maxInput)
    val info = MediaCodec.BufferInfo()
    var outBase = 0L
    var wrote = false
    try {
      for ((input, segments) in usable) {
        val ex = MediaExtractor()
        ex.setDataSource(input)
        val map = HashMap<Int, Int>()
        for (i in 0 until ex.trackCount) {
          val mime = ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME) ?: continue
          if (mime.startsWith("video/")) map[i] = videoOut
          if (mime.startsWith("audio/") && audioOut >= 0) map[i] = audioOut
          if (map.containsKey(i)) ex.selectTrack(i)
        }
        try {
      for ((startMs, endMs) in segments) {
        val endUs = endMs * 1000
        ex.seekTo(maxOf(0L, startMs) * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        var segStart = -1L
        var segLast = 0L
        while (true) {
          val track = ex.sampleTrackIndex
          if (track < 0) break
          val t = ex.sampleTime
          if (t > endUs) break
          val dst = map[track]
          if (dst != null) {
            if (segStart < 0) segStart = t
            info.offset = 0
            info.size = ex.readSampleData(buf, 0)
            if (info.size < 0) break
            info.presentationTimeUs = outBase + (t - segStart).coerceAtLeast(0)
            info.flags = if ((ex.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0
            muxer.writeSampleData(dst, buf, info)
            wrote = true
            segLast = maxOf(segLast, t - segStart)
          }
          if (!ex.advance()) break
        }
        outBase += segLast + 40_000
      }
        } finally {
          ex.release()
        }
      }
    } finally {
      try {
        if (wrote) muxer.stop()
      } catch (_: Exception) {
      }
      muxer.release()
    }
    require(wrote) { "nothing in those moments" }
    return output
  }
}
