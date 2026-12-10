package expo.modules.livestudio

import android.content.res.AssetFileDescriptor
import android.content.res.AssetManager
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.util.Log
import com.pedro.encoder.input.audio.CustomAudioEffect
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * A media file's own sound, fed into the live stream through the mic path.
 *
 * RootEncoder's audio encoder has no public "give me PCM" entry point (its AudioEncoder is
 * private to Camera2Base), but Camera2Base lets the app replace the mic's PCM with a
 * CustomAudioEffect. While a file's audio is active, the effect swaps the mic's samples for
 * the file's decoded PCM; the encoder's timestamps still come from the mic, so the sound stays
 * in step with the stream. The phone speaker stays silent (the MediaPlayer stays muted), so
 * nothing feeds back into the mic.
 *
 * The file is decoded to 44.1 kHz stereo 16-bit PCM — the format the stream's audio encoder
 * was prepared with — resampling and channel-converting on the way. A file with no audio track
 * simply has no sound: start() returns false and the caller keeps the old video-only
 * behaviour. Any decode error mid-file also degrades to silence, never to a crash or a
 * stopped video.
 */
class FileAudioFeed {

  companion object {
    private const val TAG = "FileAudioFeed"
    private const val OUT_SAMPLE_RATE = 44100
    private const val MAX_QUEUED_BYTES = 8 * 1024 * 1024
  }

  /** True while a file's audio is replacing the mic. LiveStudioView reads this to keep the mic live. */
  @Volatile
  var isActive = false
    private set

  private val lock = Any()
  private val queue = ArrayDeque<ByteArray>()
  private var queuedBytes = 0
  private var leftover: ByteArray? = null
  private var leftoverPos = 0

  @Volatile
  private var decodeThread: Thread? = null

  private fun isCurrentWorker(): Boolean = decodeThread === Thread.currentThread()

  /** The effect LiveStudioView installs once with camera.setCustomAudioEffect(). */
  val effect = object : CustomAudioEffect() {
    override fun process(pcmBuffer: ByteArray): ByteArray {
      if (!isActive) return pcmBuffer
      val out = ByteArray(pcmBuffer.size)
      var pos = 0
      synchronized(lock) {
        while (pos < out.size) {
          val chunk = leftover ?: queue.removeFirstOrNull()?.also {
            queuedBytes -= it.size
            leftover = it
            leftoverPos = 0
          } ?: break
          val take = minOf(chunk.size - leftoverPos, out.size - pos)
          chunk.copyInto(out, pos, leftoverPos, leftoverPos + take)
          leftoverPos += take
          pos += take
          if (leftoverPos >= chunk.size) leftover = null
        }
      }
      return out
    }
  }

  /**
   * Starts feeding [path]'s audio track into the stream. Returns false when the file has no
   * audio track or cannot be opened — the caller then just plays the video, as before.
   * [onEnded] runs (on the decode thread) if the file's audio plays out to its natural end;
   * callers that need the mic back at that moment use it to stop the feed.
   * [onFailed] runs (on the decode thread) if the file HAS an audio track but the decoder
   * could not turn any of it into sound — without it that failure was invisible: start()
   * had already said yes, the feed quietly turned itself off, and the stream simply never
   * got the sound (FAISAL's sponsor ads, 2026-12-08).
   */
  fun start(path: String, onEnded: (() -> Unit)? = null, onFailed: (() -> Unit)? = null): Boolean {
    stop()
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(path)
    } catch (e: Exception) {
      Log.i(TAG, "no audio: cannot open file")
      try {
        extractor.release()
      } catch (_: Exception) {
      }
      return false
    }
    return begin(extractor, null, onEnded, onFailed)
  }

  /**
   * The same feed, from a sound bundled in the app's assets (the milestone truck's horn) —
   * a clip the app ships rather than a file the user picked. Same contract as [start].
   */
  fun startAsset(assets: AssetManager, name: String, onEnded: (() -> Unit)? = null, onFailed: (() -> Unit)? = null): Boolean {
    stop()
    val afd: AssetFileDescriptor = try {
      assets.openFd(name)
    } catch (e: Exception) {
      Log.i(TAG, "no audio: asset $name not found")
      return false
    }
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
    } catch (e: Exception) {
      Log.i(TAG, "no audio: cannot open asset $name")
      try {
        extractor.release()
      } catch (_: Exception) {
      }
      try {
        afd.close()
      } catch (_: Exception) {
      }
      return false
    }
    return begin(extractor, afd, onEnded, onFailed)
  }

  /** Finds the audio track on an opened [extractor] and starts decoding it into the queue. */
  private fun begin(extractor: MediaExtractor, afd: AssetFileDescriptor?, onEnded: (() -> Unit)?, onFailed: (() -> Unit)?): Boolean {
    var audioTrack = -1
    var mime: String? = null
    for (i in 0 until extractor.trackCount) {
      val format = extractor.getTrackFormat(i)
      val m = format.getString(MediaFormat.KEY_MIME) ?: continue
      if (m.startsWith("audio/")) {
        audioTrack = i
        mime = m
        break
      }
    }
    if (audioTrack < 0 || mime == null) {
      try {
        extractor.release()
      } catch (_: Exception) {
      }
      try {
        afd?.close()
      } catch (_: Exception) {
      }
      return false // no audio track: no sound, as before
    }
    val thread = Thread({ decodeLoop(extractor, audioTrack, mime, afd, onEnded, onFailed) }, "file-audio-feed")
    synchronized(lock) {
      isActive = true
      decodeThread = thread
    }
    thread.start()
    return true
  }

  /** Stops any feeding, releases the decoder and hands the mic back. Safe to call repeatedly. */
  fun stop() {
    synchronized(lock) {
      // Retire this worker immediately. It releases its own codec in finally;
      // the UI must not wait for a codec thread to finish during a replay switch.
      decodeThread = null
      isActive = false
      queue.clear()
      queuedBytes = 0
      leftover = null
      leftoverPos = 0
    }
  }

  private fun offer(bytes: ByteArray) {
    if (bytes.isEmpty()) return
    synchronized(lock) {
      // A retired decoder may finish a buffer after a new file has started.
      if (!isCurrentWorker()) return
      queue.addLast(bytes)
      queuedBytes += bytes.size
      // The consumer (mic thread) drains in real time; if it ever falls behind, drop the
      // oldest audio rather than growing memory without bound.
      while (queuedBytes > MAX_QUEUED_BYTES && queue.size > 1) {
        val dropped = queue.removeFirst()
        queuedBytes -= dropped.size
      }
    }
  }

  private fun decodeLoop(extractor: MediaExtractor, audioTrack: Int, mime: String, afd: AssetFileDescriptor?, onEnded: (() -> Unit)?, onFailed: (() -> Unit)?) {
    val decoder: MediaCodec
    var preparingDecoder: MediaCodec? = null
    try {
      extractor.selectTrack(audioTrack)
      decoder = MediaCodec.createDecoderByType(mime)
      preparingDecoder = decoder
      decoder.configure(extractor.getTrackFormat(audioTrack), null, null, 0)
      decoder.start()
    } catch (e: Exception) {
      Log.i(TAG, "audio decode failed to start: ${e.message}")
      try {
        preparingDecoder?.release()
      } catch (_: Exception) {
      }
      try {
        extractor.release()
      } catch (_: Exception) {
      }
      try {
        afd?.close()
      } catch (_: Exception) {
      }
      // The file has an audio track but this phone could not decode it (a codec
      // it lacks, or the ad's own player holding the only decoder): say so,
      // instead of the feed dying in silence after start() promised sound.
      synchronized(lock) {
        if (!isCurrentWorker()) return
        isActive = false
        try {
          onFailed?.invoke()
        } catch (_: Exception) {
        }
      }
      return
    }
    val converter = PcmConverter()
    var outputEos = false
    // How much sound actually reached the queue: a feed that ends (or dies)
    // having produced nothing is a failure the caller should hear about.
    var offeredBytes = 0L
    try {
      converter.setFormat(extractor.getTrackFormat(audioTrack))
      val info = MediaCodec.BufferInfo()
      var inputEos = false
      while (isCurrentWorker() && !outputEos) {
        if (!inputEos) {
          val inIndex = decoder.dequeueInputBuffer(10_000)
          if (inIndex >= 0) {
            val inBuf = decoder.getInputBuffer(inIndex)!!
            val sampleSize = extractor.readSampleData(inBuf, 0)
            if (sampleSize < 0) {
              decoder.queueInputBuffer(inIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputEos = true
            } else {
              decoder.queueInputBuffer(inIndex, 0, sampleSize, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }
        val outIndex = decoder.dequeueOutputBuffer(info, 10_000)
        when {
          outIndex >= 0 -> {
            val outBuf = decoder.getOutputBuffer(outIndex)!!
            if (info.size > 0) {
              val bytes = ByteArray(info.size)
              outBuf.position(info.offset)
              outBuf.limit(info.offset + info.size)
              outBuf.get(bytes)
              val pcm = converter.convert(bytes)
              if (pcm.isNotEmpty()) {
                offeredBytes += pcm.size
                offer(pcm)
              }
            }
            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputEos = true
            decoder.releaseOutputBuffer(outIndex, false)
          }
          outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
            converter.setFormat(decoder.outputFormat)
          }
          // INFO_TRY_AGAIN_LATER: loop again.
        }
      }
      val tail = converter.flush()
      if (tail.isNotEmpty()) {
        offeredBytes += tail.size
        offer(tail)
      }
    } catch (e: Exception) {
      Log.i(TAG, "audio decode stopped: ${e.message}")
    } finally {
      try {
        decoder.stop()
      } catch (_: Exception) {
      }
      try {
        decoder.release()
      } catch (_: Exception) {
      }
      try {
        extractor.release()
      } catch (_: Exception) {
      }
      try {
        afd?.close()
      } catch (_: Exception) {
      }
    }
    // The clip played out on its own (not stopped, not failed): tell the caller, so a
    // one-shot sound (the horn) can hand the mic back instead of holding silence.
    synchronized(lock) {
    if (!isCurrentWorker()) return
    if (outputEos) {
      try {
        onEnded?.invoke()
      } catch (_: Exception) {
      }
    } else if (offeredBytes == 0L) {
      // The track existed but not one frame of sound came out of it (the decode
      // died on the way, or every sample was unreadable): the caller is told,
      // where before the stream just stayed silent and nobody knew why.
      isActive = false
      try {
        onFailed?.invoke()
      } catch (_: Exception) {
      }
    }
    }
  }

  /**
   * Decoded PCM (any sample rate, mono/stereo/multi-channel, 16-bit or float) to 44.1 kHz
   * stereo 16-bit PCM, in the order the decoder produces it. Sample-rate conversion is
   * linear interpolation between neighbouring frames, with the tail carried over so the
   * stream stays continuous across decoder chunks.
   */
  private class PcmConverter {
    private var inRate = OUT_SAMPLE_RATE
    private var inChannels = 2
    private var floatPcm = false

    // Leftover stereo frames (interleaved L,R) not yet consumed by the resampler.
    private var carry = ShortArray(0)
    private var carryFrames = 0
    private var readPos = 0.0

    fun setFormat(format: MediaFormat) {
      if (format.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
        inRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE).coerceAtLeast(1)
      }
      if (format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
        inChannels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT).coerceAtLeast(1)
      }
      floatPcm = format.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
        format.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
    }

    /** Converts one decoded chunk; returns 44.1 kHz stereo 16-bit PCM (possibly empty). */
    fun convert(bytes: ByteArray): ByteArray {
      val frames = toStereoFrames(bytes)
      appendFrames(frames)
      return emit()
    }

    /** Emits whatever is left at end of stream. */
    fun flush(): ByteArray {
      val out = ByteArrayOutputStream()
      val from = readPos.toInt().coerceIn(0, carryFrames)
      for (f in from until carryFrames) {
        writeFrame(out, carry[f * 2], carry[f * 2 + 1])
      }
      carryFrames = 0
      readPos = 0.0
      return out.toByteArray()
    }

    private fun toStereoFrames(bytes: ByteArray): ShortArray {
      val perSample = if (floatPcm) 4 else 2
      val framesIn = bytes.size / perSample / inChannels
      val out = ShortArray(framesIn * 2)
      val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
      if (floatPcm) {
        val floats = buf.asFloatBuffer()
        for (f in 0 until framesIn) {
          val l = floats.get(f * inChannels).coerceIn(-1f, 1f)
          val r = if (inChannels > 1) floats.get(f * inChannels + 1).coerceIn(-1f, 1f) else l
          out[f * 2] = (l * 32767f).toInt().toShort()
          out[f * 2 + 1] = (r * 32767f).toInt().toShort()
        }
      } else {
        val shorts = buf.asShortBuffer()
        for (f in 0 until framesIn) {
          out[f * 2] = shorts.get(f * inChannels)
          out[f * 2 + 1] = if (inChannels > 1) shorts.get(f * inChannels + 1) else out[f * 2]
        }
      }
      return out
    }

    private fun appendFrames(frames: ShortArray) {
      val need = (carryFrames + frames.size / 2) * 2
      if (carry.size < need) {
        val grown = ShortArray(maxOf(need, carry.size * 2, 4096))
        carry.copyInto(grown, 0, 0, carryFrames * 2)
        carry = grown
      }
      frames.copyInto(carry, carryFrames * 2)
      carryFrames += frames.size / 2
    }

    private fun emit(): ByteArray {
      if (carryFrames == 0) return ByteArray(0)
      if (inRate == OUT_SAMPLE_RATE) {
        val out = ByteArrayOutputStream()
        val from = readPos.toInt().coerceIn(0, carryFrames)
        for (f in from until carryFrames) writeFrame(out, carry[f * 2], carry[f * 2 + 1])
        carryFrames = 0
        readPos = 0.0
        return out.toByteArray()
      }
      val out = ByteArrayOutputStream()
      val step = inRate.toDouble() / OUT_SAMPLE_RATE.toDouble()
      while (readPos + 1.0 < carryFrames) {
        val i = readPos.toInt()
        val frac = (readPos - i).toFloat()
        for (ch in 0..1) {
          val a = carry[i * 2 + ch].toInt()
          val b = carry[(i + 1) * 2 + ch].toInt()
          writeFrameSample(out, (a + (b - a) * frac).toInt().coerceIn(-32768, 32767))
        }
        readPos += step
      }
      val drop = readPos.toInt()
      if (drop > 0) {
        carry.copyInto(carry, 0, drop * 2, carryFrames * 2)
        carryFrames -= drop
        readPos -= drop
      }
      return out.toByteArray()
    }

    private fun writeFrame(out: ByteArrayOutputStream, l: Short, r: Short) {
      writeFrameSample(out, l.toInt())
      writeFrameSample(out, r.toInt())
    }

    private fun writeFrameSample(out: ByteArrayOutputStream, v: Int) {
      out.write(v and 0xFF)
      out.write((v shr 8) and 0xFF)
    }
  }
}
