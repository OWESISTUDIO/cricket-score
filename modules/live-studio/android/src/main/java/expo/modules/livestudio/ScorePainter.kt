package expo.modules.livestudio

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.RectF
import android.graphics.Typeface
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * Paints the broadcast scoreboard into a transparent 1280×720 bitmap that RootEncoder lays over
 * the camera picture. The data comes ready-made from the app's score model (same texts, same
 * colours), so the stream looks exactly like the app. Mirrors src/camera/drawScore.ts.
 */
class ScorePainter {
  companion object {
    const val W = 1280
    const val H = 720
  }

  val bitmap: Bitmap = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
  private val canvas = Canvas(bitmap)
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
  private val normal = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)

  private fun color(hex: String?, fallback: Int = Color.WHITE): Int =
    try {
      if (hex.isNullOrBlank() || hex == "transparent") fallback else Color.parseColor(hex)
    } catch (_: IllegalArgumentException) {
      fallback
    }

  /** Near-black or white, whichever contrasts more (WCAG) — same rule as the app's readableOn. */
  private fun readableOn(c: Int): Int {
    fun lin(v: Int): Double {
      val s = v / 255.0
      return if (s <= 0.03928) s / 12.92 else Math.pow((s + 0.055) / 1.055, 2.4)
    }
    val l = 0.2126 * lin(Color.red(c)) + 0.7152 * lin(Color.green(c)) + 0.0722 * lin(Color.blue(c))
    val onWhite = 1.05 / (l + 0.05)
    val onBlack = (l + 0.05) / (0.0056 + 0.05)
    return if (onBlack >= onWhite) Color.parseColor("#111111") else Color.WHITE
  }

  private fun text(size: Float, face: Typeface, c: Int, align: Paint.Align = Paint.Align.LEFT) {
    paint.reset()
    paint.isAntiAlias = true
    paint.textSize = size
    paint.typeface = face
    paint.color = c
    paint.textAlign = align
  }

  private fun fit(s: String, maxWidth: Float): String {
    if (paint.measureText(s) <= maxWidth) return s
    var t = s
    while (t.length > 1 && paint.measureText("$t…") > maxWidth) t = t.dropLast(1)
    return "$t…"
  }

  /** Clears and redraws. `celebration` is (label, colour, progress 0..1) or null. */
  fun paint(model: JSONObject?, celebration: Triple<String, String, Float>?) {
    canvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
    if (model != null) drawBar(model)
    if (celebration != null) drawCelebration(celebration.first, color(celebration.second), celebration.third)
  }

  private fun drawBar(m: JSONObject) {
    val p = m.optJSONObject("palette") ?: return
    val bg = color(p.optString("bg"), Color.BLACK)
    val panel = color(p.optString("panel"), Color.DKGRAY)
    val ink = color(p.optString("text"))
    val muted = color(p.optString("muted"), Color.LTGRAY)
    val accent = color(p.optString("accent"), Color.YELLOW)
    val banner = m.optString("banner", "").takeIf { it.isNotBlank() && it != "null" }
    val corner = min(m.optDouble("corner", 14.0).toFloat(), 18f)

    val barH = 92f
    val x0 = 40f
    val w = W - 80f
    val y0 = H - barH - (if (banner != null) 64f else 30f)
    val bar = RectF(x0, y0, x0 + w, y0 + barH)

    // Shadow + background
    paint.reset()
    paint.isAntiAlias = true
    paint.color = bg
    paint.setShadowLayer(18f, 0f, 4f, Color.argb(90, 0, 0, 0))
    canvas.drawRoundRect(bar, corner, corner, paint)
    paint.clearShadowLayer()

    canvas.save()
    val clip = android.graphics.Path().apply { addRoundRect(bar, corner, corner, android.graphics.Path.Direction.CW) }
    canvas.clipPath(clip)

    // Team block
    val team = m.optJSONObject("team")
    val teamColour = color(team?.optString("colour"), Color.RED)
    val teamW = 120f
    paint.reset()
    paint.color = teamColour
    canvas.drawRect(x0, y0, x0 + teamW, y0 + barH, paint)
    text(34f, bold, readableOn(teamColour), Paint.Align.CENTER)
    canvas.drawText(team?.optString("short") ?: "", x0 + teamW / 2, y0 + barH / 2 + 12f, paint)

    // Score and overs
    var x = x0 + teamW + 22f
    val score = m.optString("score")
    text(44f, bold, ink)
    canvas.drawText(score, x, y0 + 52f, paint)
    val scoreW = paint.measureText(score)
    text(18f, normal, muted)
    canvas.drawText("${m.optString("overs")} ov", x, y0 + 78f, paint)
    x += max(scoreW, 110f) + 24f

    // Batters panel
    val bowlerW = 330f
    val batW = x0 + w - bowlerW - x
    paint.reset()
    paint.color = panel
    canvas.drawRect(x, y0, x + batW, y0 + barH, paint)
    val batters = m.optJSONArray("batters")
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      val y = y0 + 34f + i * 32f
      val onStrike = b.optBoolean("onStrike")
      if (onStrike) {
        paint.reset()
        paint.isAntiAlias = true
        paint.color = accent
        canvas.drawCircle(x + 18f, y - 7f, 5f, paint)
      }
      text(22f, if (onStrike) bold else normal, ink, Paint.Align.RIGHT)
      val fig = "${b.optInt("runs")} (${b.optInt("balls")})"
      canvas.drawText(fig, x + batW - 16f, y, paint)
      val figW = paint.measureText(fig)
      text(22f, if (onStrike) bold else normal, ink)
      canvas.drawText(fit(b.optString("name"), batW - figW - 60f), x + 32f, y, paint)
    }

    // Bowler + this over
    val bx = x0 + w - bowlerW + 16f
    text(19f, bold, ink)
    val bowler = m.optJSONObject("bowler")
    val bowlerLine = if (bowler != null) "${bowler.optString("name")}  ${bowler.optString("figures")}" else m.optString("opponent")
    canvas.drawText(fit(bowlerLine, bowlerW - 32f), bx, y0 + 32f, paint)
    var cx = bx
    val chips = m.optJSONArray("chips")
    val from = max(0, (chips?.length() ?: 0) - 8)
    for (i in from until (chips?.length() ?: 0)) cx += chip(chips!!.getJSONObject(i), cx, y0 + 48f, 30f) + 6f
    canvas.restore()

    // Banner under the bar
    if (banner != null) {
      text(20f, bold, readableOn(accent))
      val bw = paint.measureText(banner) + 32f
      paint.reset()
      paint.isAntiAlias = true
      paint.color = accent
      val r = RectF(x0, y0 + barH + 10f, x0 + bw, y0 + barH + 46f)
      canvas.drawRoundRect(r, 12f, 12f, paint)
      text(20f, bold, readableOn(accent))
      canvas.drawText(banner, x0 + 16f, y0 + barH + 35f, paint)
    }
  }

  private fun chip(c: JSONObject, x: Float, y: Float, size: Float): Float {
    val label = c.optString("label")
    text(size * 0.48f, bold, color(c.optString("fg")), Paint.Align.CENTER)
    val w = max(size, paint.measureText(label) + size * 0.5f)
    val r = RectF(x, y, x + w, y + size)
    val bg = c.optString("bg")
    if (bg != "transparent") {
      paint.reset()
      paint.isAntiAlias = true
      paint.color = color(bg)
      canvas.drawRoundRect(r, size / 2, size / 2, paint)
    }
    val border = c.optString("border", "")
    if (border.isNotBlank() && border != "null") {
      paint.reset()
      paint.isAntiAlias = true
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = 2f
      paint.color = color(border)
      canvas.drawRoundRect(r, size / 2, size / 2, paint)
    }
    text(size * 0.48f, bold, color(c.optString("fg")), Paint.Align.CENTER)
    canvas.drawText(label, x + w / 2, y + size / 2 + size * 0.17f, paint)
    return w
  }

  private fun drawCelebration(label: String, colour: Int, t: Float) {
    val appear = min(1f, t / 0.18f)
    val leave = if (t > 0.82f) (1f - t) / 0.18f else 1f
    val alpha = max(0f, min(appear, leave))
    val back = 1.7f
    val k = appear - 1f
    val scale = 0.6f + 0.4f * (1f + (back + 1f) * k.pow(3) + back * k.pow(2))
    canvas.save()
    canvas.translate(W / 2f, H * 0.42f)
    canvas.scale(scale, scale)
    text(96f, bold, readableOn(colour), Paint.Align.CENTER)
    val w = paint.measureText(label) + 120f
    paint.reset()
    paint.isAntiAlias = true
    paint.color = colour
    paint.alpha = (alpha * 255).toInt()
    paint.setShadowLayer(30f, 0f, 6f, Color.argb((alpha * 100).toInt(), 0, 0, 0))
    canvas.drawRoundRect(RectF(-w / 2, -76f, w / 2, 76f), 76f, 76f, paint)
    text(96f, bold, readableOn(colour), Paint.Align.CENTER)
    paint.alpha = (alpha * 255).toInt()
    canvas.drawText(label, 0f, 34f, paint)
    canvas.restore()
  }
}
