package expo.modules.livestudio

import android.media.MediaCodec
import android.media.MediaFormat
import com.pedro.common.AudioCodec
import com.pedro.common.VideoCodec
import com.pedro.library.base.recording.RecordController
import com.pedro.library.util.AndroidMuxerRecordController
import java.io.FileDescriptor
import java.nio.ByteBuffer

/**
 * The camera's one RecordController slot, split in two.
 *
 * RootEncoder gives a camera exactly one record controller, and the frames it is
 * handed are the composited stream picture — scoreboard, sponsor ads and all. That
 * stays the main recording, delegated here to a stock AndroidMuxerRecordController,
 * so the main recording behaves exactly as it did before this class existed.
 *
 * Riding alongside it, the CleanRecorder writes the camera-only twin of every
 * piece: the video frames it is handed go ONLY to the main controller (they are
 * the composited picture), the microphone audio goes to BOTH (the clean recording
 * keeps the same sound), and the clean controller's video comes from its own
 * encoder, fed by the CleanTapFilter in the GL chain. Status, running state and
 * keyframe requests all speak for the main recording, which is what the camera
 * library itself checks.
 */
class TeeRecordController(private val clean: CleanRecorder) : RecordController {
  private val main = AndroidMuxerRecordController()

  override fun startRecord(path: String, listener: RecordController.Listener?, tracks: RecordController.RecordTracks) {
    // Clean first, so its tap is armed before the first frames flow. A clean
    // failure never fails the main recording: CleanRecorder.start keeps it.
    clean.start(path, tracks)
    try {
      main.startRecord(path, listener, tracks)
    } catch (e: Exception) {
      clean.stop()
      throw e
    }
  }

  override fun startRecord(fd: FileDescriptor, listener: RecordController.Listener?, tracks: RecordController.RecordTracks) {
    // No path to derive a clean file name from. The app always records by path.
    main.startRecord(fd, listener, tracks)
  }

  override fun stopRecord() {
    clean.stop()
    main.stopRecord()
  }

  override fun recordVideo(videoBuffer: ByteBuffer, videoInfo: MediaCodec.BufferInfo) {
    main.recordVideo(videoBuffer, videoInfo)
  }

  override fun recordAudio(audioBuffer: ByteBuffer, audioInfo: MediaCodec.BufferInfo) {
    main.recordAudio(audioBuffer, audioInfo)
    clean.recordAudio(audioBuffer, audioInfo)
  }

  override fun setVideoFormat(videoFormat: MediaFormat) {
    // The composited picture's format: the main recording's alone. The clean
    // recording's video format arrives from its own encoder.
    main.setVideoFormat(videoFormat)
  }

  override fun setAudioFormat(audioFormat: MediaFormat) {
    main.setAudioFormat(audioFormat)
    clean.setAudioFormat(audioFormat)
  }

  override fun resetFormats() {
    main.resetFormats()
    clean.resetFormats()
  }

  override fun isRunning(): Boolean = main.isRunning()

  override fun isRecording(): Boolean = main.isRecording()

  override fun setVideoCodec(videoCodec: VideoCodec) {
    main.setVideoCodec(videoCodec)
    clean.setVideoCodec(videoCodec)
  }

  override fun setAudioCodec(audioCodec: AudioCodec) {
    main.setAudioCodec(audioCodec)
    clean.setAudioCodec(audioCodec)
  }

  override fun pauseRecord() {
    main.pauseRecord()
    clean.pause()
  }

  override fun resumeRecord() {
    main.resumeRecord()
    clean.resume()
  }

  override fun updateInfo(videoCodec: VideoCodec, audioCodec: AudioCodec) {
    main.updateInfo(videoCodec, audioCodec)
    clean.updateInfo(videoCodec, audioCodec)
  }

  override fun getVideoCodec(): VideoCodec = main.getVideoCodec()

  override fun getAudioCodec(): AudioCodec = main.getAudioCodec()

  override fun setRequestKeyFrame(requestKeyFrame: RecordController.RequestKeyFrame?) {
    // The camera's keyframe requests are about its own encoders (the main
    // recording's frames); the clean muxer asks its own encoder directly.
    main.setRequestKeyFrame(requestKeyFrame)
  }

  override fun getStatus(): RecordController.Status = main.getStatus()
}
