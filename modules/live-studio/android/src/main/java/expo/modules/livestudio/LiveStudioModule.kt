package expo.modules.livestudio

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LiveStudioModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LiveStudio")

    // Cuts the 4s, 6s and wickets out of a recorded match into one video (no re-encode).
    AsyncFunction("makeHighlights") { input: String, segments: List<List<Double>>, output: String ->
      Highlights.make(input, segments.map { Pair(it[0].toLong(), it[1].toLong()) }, output)
    }

    // Several recorded pieces of a match into one video: [[path, [[startMs, endMs], ...]], ...].
    AsyncFunction("makeHighlightsMany") { parts: List<Map<String, Any?>>, output: String ->
      Highlights.makeMany(
        parts.map { p ->
          @Suppress("UNCHECKED_CAST")
          val segs = (p["segments"] as? List<List<Double>>).orEmpty().map { Pair(it[0].toLong(), it[1].toLong()) }
          Pair(p["path"] as String, segs)
        },
        output,
      )
    }

    // Motion samples out of the last windowMs of a replay clip, every stepMs, for
    // automatic ball-speed detection (BallSpeedDetect.kt). Returns a JSON string.
    AsyncFunction("sampleMotion") { path: String, windowMs: Double, stepMs: Double ->
      BallSpeedDetect.sampleMotion(path, windowMs.toLong(), stepMs.toLong())
    }

    // This phone's LAN address (WiFi or hotspot), for the second camera's feed.
    // Null when there is no local network — on mobile data alone the two camera
    // phones cannot reach each other, so two angles do not work.
    AsyncFunction("getLanAddress") {
      var found: String? = null
      try {
        val interfaces = java.net.NetworkInterface.getNetworkInterfaces()
        while (interfaces.hasMoreElements()) {
          val nic = interfaces.nextElement()
          if (!nic.isUp || nic.isLoopback) continue
          for (address in nic.inetAddresses) {
            if (address is java.net.Inet4Address && address.isSiteLocalAddress) {
              // Prefer the WiFi interface (wlan0 / the hotspot's ap0) over others.
              if (nic.name.startsWith("wlan") || nic.name.startsWith("ap")) return@AsyncFunction address.hostAddress
              if (found == null) found = address.hostAddress
            }
          }
        }
      } catch (_: Exception) {
      }
      found
    }

    View(LiveStudioView::class) {
      Events("onStatus", "onZoom", "onExposure", "onRecord", "onReplay", "onAdVideo", "onFeed")

      Prop("urls") { view: LiveStudioView, urls: List<String>? -> view.setUrls(urls ?: emptyList()) }
      Prop("resumeBreak") { view: LiveStudioView, on: Boolean? -> view.setResumeBreak(on == true) }
      Prop("streaming") { view: LiveStudioView, on: Boolean? -> view.setStreaming(on == true) }
      Prop("facing") { view: LiveStudioView, facing: String? -> view.setFacing(facing ?: "back") }
      Prop("overlay") { view: LiveStudioView, json: String? -> view.setOverlay(json) }
      Prop("overlayImage") { view: LiveStudioView, uri: String? -> view.setOverlayImage(uri) }
      Prop("orientation") { view: LiveStudioView, o: String? -> view.setScreenWay(o ?: "") }
      Prop("mic") { view: LiveStudioView, on: Boolean? -> view.setMic(on != false) }
      Prop("quality") { view: LiveStudioView, q: Int? -> view.setQuality(q ?: 1080) }
      Prop("recordOnly") { view: LiveStudioView, on: Boolean? -> view.setRecordOnly(on == true) }
      Prop("replayAsk") { view: LiveStudioView, v: String? -> view.setReplayAsk(v ?: "") }
      Prop("record") { view: LiveStudioView, on: Boolean? -> view.setRecord(on != false) }
      Prop("zoomTo") { view: LiveStudioView, z: String? -> view.setZoomTo(z ?: "") }
      Prop("brightness") { view: LiveStudioView, b: Double? -> view.setBrightness((b ?: 1.0).toFloat()) }
      Prop("exposureCompensation") { view: LiveStudioView, value: Int? -> view.setExposureCompensation(value ?: 0) }
      Prop("exposureLock") { view: LiveStudioView, locked: Boolean? -> view.setExposureLock(locked == true) }
      Prop("focusAt") { view: LiveStudioView, f: String? -> view.setFocusAt(f ?: "") }
      Prop("adVideo") { view: LiveStudioView, v: String? -> view.setAdVideo(v ?: "") }
      Prop("celebration") { view: LiveStudioView, json: String? -> view.setCelebration(json) }
      /** JSON {port}: listen on the LAN for the second camera's feed (main camera). */
      Prop("feedListen") { view: LiveStudioView, json: String? -> view.setFeedListen(json ?: "") }
      /** "1|id" / "2|id": which camera angle is live (a new id applies it once). */
      Prop("angle") { view: LiveStudioView, v: String? -> view.setAngle(v ?: "") }

      OnViewDestroys { view: LiveStudioView -> view.release() }
    }

    View(CameraFeedView::class) {
      Events("onFeedStatus")

      Prop("host") { view: CameraFeedView, host: String? -> view.setHost(host ?: "") }
      Prop("port") { view: CameraFeedView, port: Int? -> view.setPort(port ?: FEED_PORT) }
      Prop("sending") { view: CameraFeedView, on: Boolean? -> view.setSending(on == true) }

      OnViewDestroys { view: CameraFeedView -> view.release() }
    }
  }
}
