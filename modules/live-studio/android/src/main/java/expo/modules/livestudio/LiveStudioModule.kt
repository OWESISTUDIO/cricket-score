package expo.modules.livestudio

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LiveStudioModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LiveStudio")

    View(LiveStudioView::class) {
      Events("onStatus", "onZoom")

      Prop("urls") { view: LiveStudioView, urls: List<String>? -> view.setUrls(urls ?: emptyList()) }
      Prop("streaming") { view: LiveStudioView, on: Boolean? -> view.setStreaming(on == true) }
      Prop("facing") { view: LiveStudioView, facing: String? -> view.setFacing(facing ?: "back") }
      Prop("overlay") { view: LiveStudioView, json: String? -> view.setOverlay(json) }
      Prop("overlayImage") { view: LiveStudioView, uri: String? -> view.setOverlayImage(uri) }
      Prop("orientation") { view: LiveStudioView, o: String? -> view.setScreenWay(o ?: "") }
      Prop("mic") { view: LiveStudioView, on: Boolean? -> view.setMic(on != false) }
      Prop("quality") { view: LiveStudioView, q: Int? -> view.setQuality(q ?: 1080) }
      Prop("zoomTo") { view: LiveStudioView, z: String? -> view.setZoomTo(z ?: "") }
      Prop("celebration") { view: LiveStudioView, json: String? -> view.setCelebration(json) }

      OnViewDestroys { view: LiveStudioView -> view.release() }
    }
  }
}
