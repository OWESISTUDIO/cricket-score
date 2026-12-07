package expo.modules.livestudio

import android.content.Context
import android.graphics.SurfaceTexture
import android.os.Handler
import android.os.Looper
import android.view.TextureView
import android.view.ViewGroup
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/**
 * The second camera phone's screen: its own camera, previewed so the operator can
 * aim it, and sent to the main phone over the local network when `sending` is on.
 * The main phone switches this picture into the one stream; this phone never
 * streams to YouTube or Facebook itself.
 *
 * Props from JS: `host` / `port` (the main phone's LAN address, from the owner's
 * order), `sending` (start/stop the feed). Reports back through `onFeedStatus`:
 * preview | connecting | sending | reconnecting | failed.
 */
class CameraFeedView(context: Context, appContext: AppContext) : ExpoView(context, appContext), TextureView.SurfaceTextureListener {
  private val onFeedStatus by EventDispatcher<Map<String, Any?>>()
  private val main = Handler(Looper.getMainLooper())

  private val textureView = TextureView(context).apply {
    layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
  }
  private val sender: CameraFeedSender = CameraFeedSender(context, object : CameraFeedSender.Callbacks {
    override fun onStatus(state: String, message: String?) {
      main.post { onFeedStatus(mapOf("state" to state, "message" to message)) }
      if (state == "preview") {
        main.post {
          // The camera is open now: the real sensor size/rotation are known, so
          // the preview's upright transform is exact (it was a guess before).
          if (textureView.width > 0 && textureView.height > 0) {
            textureView.setTransform(sender.previewTransform(textureView.width, textureView.height))
          }
          if (wantSending) startSendingNow()
        }
      }
    }
  })

  private var host = ""
  private var port = FEED_PORT
  private var wantSending = false
  private var previewReady = false

  init {
    addView(textureView)
    textureView.surfaceTextureListener = this
  }

  fun setHost(value: String) {
    host = value.trim()
  }

  fun setPort(value: Int) {
    if (value > 0 && value <= 65535) port = value
  }

  fun setSending(on: Boolean) {
    wantSending = on
    if (!on) {
      sender.stopSending()
      return
    }
    if (previewReady) startSendingNow()
    // Otherwise the preview callback above starts it as soon as the camera is up.
  }

  private fun startSendingNow() {
    if (host.isEmpty()) {
      onFeedStatus(mapOf("state" to "failed", "message" to "The main camera's address is missing"))
      return
    }
    sender.startSending(host, port)
  }

  override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
    textureView.setTransform(sender.previewTransform(width, height))
    previewReady = true
    sender.startPreview(texture)
  }

  override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) {
    textureView.setTransform(sender.previewTransform(width, height))
  }

  override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
    previewReady = false
    return true
  }

  override fun onSurfaceTextureUpdated(texture: SurfaceTexture) {}

  fun release() {
    wantSending = false
    sender.stop()
  }
}
