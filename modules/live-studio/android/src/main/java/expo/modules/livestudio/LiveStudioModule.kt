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

    View(LiveStudioView::class) {
      Events("onStatus", "onZoom", "onExposure", "onRecord", "onReplay", "onAdVideo")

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

      OnViewDestroys { view: LiveStudioView -> view.release() }
    }
  }
}
