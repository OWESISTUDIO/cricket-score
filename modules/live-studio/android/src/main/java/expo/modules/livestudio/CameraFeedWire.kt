package expo.modules.livestudio

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.json.JSONObject

/**
 * The second camera's feed, phone to phone over the local network (same WiFi, or one
 * phone's hotspot — see src/live/cameraAngles.ts for why the networks must match).
 *
 * Wire: a stream of records, each `[4-byte big-endian length][1-byte type][payload]`.
 * Type 'H' is a JSON header `{v:1, width, height, rotation}` — rotation is the degrees
 * clockwise to turn the picture upright (0/90/180/270). The sender sends it on connect
 * and again if anything about the picture changes. Type 'F' is one H.264 NAL unit
 * (Annex-B without start codes). SPS (type 7) and PPS (type 8) travel as 'F' records
 * before the first keyframe and before every keyframe after that, so the decoder can
 * start (or recover) at any keyframe. No audio travels: the stream's sound always
 * comes from the main phone's microphone.
 *
 * The link is TCP, not UDP: on a weak hotspot signal the sender slows down and drops
 * expendable frames instead of the picture freezing, and a dropped connection is
 * noticed at once (the stream falls back to Camera 1 by itself).
 */

/** Port the main phone listens on (same value as FEED_PORT in cameraAngles.ts). */
const val FEED_PORT = 19876

/** Longest a frame may wait in the sender's queue before it is dropped as stale. */
const val FEED_QUEUE_MAX_FRAMES = 90

object CameraFeedWire {
  const val HEADER: Byte = 'H'.code.toByte()
  const val FRAME: Byte = 'F'.code.toByte()

  fun writeRecord(out: DataOutputStream, type: Byte, payload: ByteArray) {
    out.writeInt(payload.size + 1)
    out.writeByte(type.toInt())
    out.write(payload)
  }

  /** Reads one record, or null on a clean end of stream. Throws on a broken stream. */
  @Throws(IOException::class)
  fun readRecord(input: DataInputStream): Pair<Byte, ByteArray>? {
    val length = try {
      input.readInt()
    } catch (_: java.io.EOFException) {
      return null
    }
    if (length < 1 || length > 8 * 1024 * 1024) throw IOException("bad feed record length $length")
    val type = input.readByte()
    val payload = ByteArray(length - 1)
    input.readFully(payload)
    return Pair(type, payload)
  }

  fun headerJson(width: Int, height: Int, rotation: Int): ByteArray =
    JSONObject().apply {
      put("v", 1)
      put("width", width)
      put("height", height)
      put("rotation", rotation)
    }.toString().toByteArray(Charsets.UTF_8)

  /** The header the sender sent, or null when it is not one. */
  fun parseHeader(payload: ByteArray): Triple<Int, Int, Int>? {
    return try {
      val j = JSONObject(String(payload, Charsets.UTF_8))
      if (j.optInt("v", 0) != 1) return null
      val w = j.optInt("width", 0)
      val h = j.optInt("height", 0)
      val r = j.optInt("rotation", 0)
      if (w <= 0 || h <= 0 || (r != 0 && r != 90 && r != 180 && r != 270)) null else Triple(w, h, r)
    } catch (_: Exception) {
      null
    }
  }

  /** NAL unit type: the low 5 bits of the first byte. */
  fun nalType(nal: ByteArray): Int = if (nal.isEmpty()) -1 else nal[0].toInt() and 0x1F

  fun isParameterSet(nal: ByteArray): Boolean {
    val t = nalType(nal)
    return t == 7 || t == 8
  }

  fun isKeyFrame(nal: ByteArray): Boolean = nalType(nal) == 5

  fun intBytes(value: Int): ByteArray =
    ByteBuffer.allocate(4).order(ByteOrder.BIG_ENDIAN).putInt(value).array()
}
