package expo.modules.livestudio

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/** A big moment to sweep across the picture; `t` is its progress 0..1. */
data class Celebration(val label: String, val colour: String, val sub: String, val accent: String, val t: Float)

/** The replay wipe: a full-screen band sweeping across (t 0→1), covering everything at the middle. */
data class Stinger(val label: String, val sub: String, val colour: String, val accent: String, val t: Float)

/**
 * Paints the broadcast scoreboard into a transparent bitmap the size of the stream (1280×720 when
 * the phone is held sideways, 720×1280 when upright) that RootEncoder lays over the camera
 * picture. The bitmap always matches the stream's shape, so the bar is never stretched; an upright
 * stream gets a compact two-row bar that fits its width. The data comes ready-made from the app's
 * score model (same texts, same colours). Mirrors src/camera/drawScore.ts for the wide layout.
 */
/**
 * Draws in W×H units (1280×720 or 720×1280) onto a bitmap k times larger, so a Full HD stream gets
 * a sharp scoreboard without redrawing the layout.
 */
class ScorePainter(val W: Int = 1280, val H: Int = 720, private val k: Float = 1f) {
  companion object {
    private const val SLANT = 22f
  }

  private val tall = H > W

  val bitmap: Bitmap = Bitmap.createBitmap((W * k).toInt(), (H * k).toInt(), Bitmap.Config.ARGB_8888)
  private val canvas = Canvas(bitmap)
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  // Roboto Condensed ships with Android as "sans-serif-condensed": the TV-graphics face.
  private val heavy = Typeface.create("sans-serif-condensed", Typeface.BOLD)
  private val heavyItalic = Typeface.create("sans-serif-condensed", Typeface.BOLD_ITALIC)
  private val normal = Typeface.create("sans-serif-condensed", Typeface.NORMAL)

  private fun color(hex: String?, fallback: Int = Color.WHITE): Int =
    try {
      if (hex.isNullOrBlank() || hex == "transparent" || hex == "null") fallback else Color.parseColor(hex)
    } catch (_: IllegalArgumentException) {
      fallback
    }

  /**
   * The batting side's gallery-picked logo, decoded once per file and reused: paint() runs
   * every frame, so decoding the file there would stall the stream. Only a local file is
   * ever decoded — the score model only carries local logos, and anything remote (or a
   * content:// URI this process cannot read) simply yields null and the short name is
   * drawn instead. Nothing here ever fetches a URL.
   */
  private val logoCache = mutableMapOf<String, Bitmap?>()

  private fun logoBitmap(path: String?): Bitmap? {
    if (path.isNullOrBlank()) return null
    if (!logoCache.containsKey(path)) {
      logoCache[path] = try {
        val file = path.removePrefix("file://")
        if (file.startsWith("http") || file.startsWith("content://") || file.startsWith("blob:") || file.startsWith("data:")) null
        else BitmapFactory.decodeFile(file)
      } catch (_: Exception) {
        null
      }
    }
    return logoCache[path]
  }

  /** A logo in a white circle, centred on (cx, cy); a missing logo is the caller's problem. */
  private fun drawLogo(bitmap: Bitmap, cx: Float, cy: Float, r: Float) {
    fill(Color.WHITE)
    canvas.drawCircle(cx, cy, r, paint)
    canvas.save()
    canvas.clipPath(Path().apply { addCircle(cx, cy, r, Path.Direction.CW) })
    paint.reset()
    paint.isAntiAlias = true
    paint.isFilterBitmap = true
    canvas.drawBitmap(bitmap, null, RectF(cx - r, cy - r, cx + r, cy + r), paint)
    canvas.restore()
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

  private fun fill(c: Int) {
    paint.reset()
    paint.isAntiAlias = true
    paint.color = c
  }

  private fun fit(s: String, maxWidth: Float): String {
    if (paint.measureText(s) <= maxWidth) return s
    var t = s
    while (t.length > 1 && paint.measureText("$t…") > maxWidth) t = t.dropLast(1)
    return "$t…"
  }

  /** Clears and redraws: the app's own picture of the scoreboard if given, else the native bar. */
  private val moments by lazy { MomentPainter(W.toFloat(), H.toFloat()) }

  fun paint(model: JSONObject?, celebration: Celebration?, image: Bitmap? = null, stinger: Stinger? = null, moment: MomentFrame? = null, connectionBreak: Boolean = false) {
    canvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
    canvas.save()
    canvas.scale(k, k)
    if (connectionBreak) {
      drawConnectionBreak()
      canvas.restore()
      return
    }
    if (image != null) {
      paint.reset()
      paint.isAntiAlias = true
      paint.isFilterBitmap = true
      canvas.drawBitmap(image, null, RectF(0f, 0f, W.toFloat(), H.toFloat()), paint)
    } else if (model != null) {
      drawBar(model)
    }
    if (celebration != null) drawCelebration(celebration)
    if (stinger != null) drawStinger(stinger)
    if (moment != null) moments.draw(canvas, moment)
    canvas.restore()
  }

  private fun drawConnectionBreak() {
    canvas.drawColor(Color.rgb(10, 16, 36))
    val x = W / 2f
    val y = H / 2f
    text(24f, heavy, Color.WHITE, Paint.Align.CENTER)
    canvas.drawText("LIVE BREAK", x, y - 78f, paint)
    text(46f, heavy, Color.rgb(255, 201, 60), Paint.Align.CENTER)
    canvas.drawText("MATCH WILL BE", x, y, paint)
    canvas.drawText("CONTINUED SHORTLY", x, y + 55f, paint)
  }

  /**
   * A broadcast replay wipe: an accent edge and a coloured band, wider than the frame and slanted,
   * cross from left to right. Between t 0.42 and 0.58 the frame is fully covered (the picture
   * underneath changes there), with the moment (SIX, WICKET…) big and REPLAY under it.
   */
  private fun drawStinger(s: Stinger) {
    val w = W.toFloat()
    val h = H.toFloat()
    val slant = h * 0.35f
    val band = w + slant * 2 + 40f
    // Ease in to cover, hold, ease out to the right.
    val x = when {
      s.t < 0.42f -> -band + (band + 0f) * easeOut(s.t / 0.42f) - slant
      s.t < 0.58f -> -slant - 20f
      else -> -slant - 20f + (w + slant + 60f) * easeIn((s.t - 0.58f) / 0.42f)
    }
    val colour = color(s.colour, Color.rgb(209, 15, 37))
    val accent = color(s.accent, Color.rgb(255, 201, 60))

    fill(accent)
    canvas.drawPath(Path().apply {
      moveTo(x + band - 10f, 0f)
      lineTo(x + band + 50f, 0f)
      lineTo(x + band + 50f - slant, h)
      lineTo(x + band - 10f - slant, h)
      close()
    }, paint)
    fill(colour)
    canvas.drawPath(Path().apply {
      moveTo(x, 0f)
      lineTo(x + band, 0f)
      lineTo(x + band - slant, h)
      lineTo(x - slant, h)
      close()
    }, paint)

    // The words ride with the band, so they arrive and leave with it.
    val cx = x + band / 2 - slant / 2
    val ink = readableOn(colour)
    text(if (tall) 150f else 190f, heavyItalic, ink, Paint.Align.CENTER)
    canvas.drawText(s.label, cx, h / 2 + (if (tall) 40f else 50f), paint)
    if (s.sub.isNotBlank()) {
      text(if (tall) 40f else 46f, heavy, accent, Paint.Align.CENTER)
      paint.letterSpacing = 0.3f
      canvas.drawText(s.sub, cx, h / 2 + (if (tall) 110f else 130f), paint)
      paint.letterSpacing = 0f
    }
  }

  private fun drawBar(m: JSONObject) {
    if (m.optString("layout") == "tvbug" && !tall) drawTvBug(m)
    else if (tall) drawTall(m) else drawWide(m)
  }

  /**
   * TV score bug: a white bar, round batting badge left and bowling badge right, the two
   * batters, a black centre block (team v team, the big score, the overs — no powerplay
   * marker) with the orange line under it for the chase, the rates, or the result. The
   * bowler's figures drop their brackets ("0-9 1.3"), and the batters show runs and balls
   * with no brackets, as in the photo. Coordinates are the 1280×720 wide frame.
   */
  private fun drawTvBug(m: JSONObject) {
    val p = m.optJSONObject("palette") ?: return
    val bg = color(p.optString("bg"), Color.WHITE)
    val ink = color(p.optString("text"), Color.BLACK)
    val muted = color(p.optString("muted"), Color.GRAY)
    val accent = color(p.optString("accent"), Color.rgb(255, 122, 0))
    val bugStrip = m.optString("bugStrip", "")
    val stripH = if (bugStrip.isNotBlank()) 30f else 0f
    val corner = min(m.optDouble("corner", 8.0).toFloat(), 8f)

    val barH = 84f
    val x0 = 40f
    val w = W - 80f
    val y0 = H - 28f - stripH - barH
    val bar = RectF(x0, y0, x0 + w, y0 + barH)

    fill(bg)
    paint.setShadowLayer(22f, 0f, 4f, Color.argb(115, 0, 0, 0))
    canvas.drawRoundRect(bar, corner, corner, paint)
    paint.clearShadowLayer()
    canvas.save()
    canvas.clipPath(Path().apply { addRoundRect(bar, corner, corner, Path.Direction.CW) })

    val team = m.optJSONObject("team")
    val teamColour = color(team?.optString("colour"), Color.RED)
    val oppColour = color(m.optString("opponentColour"), Color.RED)

    // Round badges at each end: short code over BATTING / BOWLING.
    fun badge(cx: Float, colour: Int, short: String, label: String) {
      fill(colour)
      canvas.drawCircle(cx, y0 + barH / 2, 40f, paint)
      val badgeInk = readableOn(colour)
      text(26f, heavy, badgeInk, Paint.Align.CENTER)
      canvas.drawText(short.uppercase(), cx, y0 + barH / 2 - 6f, paint)
      text(11f, heavy, badgeInk, Paint.Align.CENTER)
      canvas.drawText(label, cx, y0 + barH / 2 + 18f, paint)
    }
    badge(x0 + 46f, teamColour, team?.optString("short") ?: "", "BATTING")

    // Batters: striker marked ›, name, runs and balls with no brackets.
    val centreW = 360f
    val centreX = x0 + (w - centreW) / 2
    val batX = x0 + 96f
    val batW = centreX - batX - 10f
    val batters = m.optJSONArray("batters")
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      val y = y0 + 34f + i * 30f
      val onStrike = b.optBoolean("onStrike")
      if (onStrike) {
        text(22f, heavy, accent)
        canvas.drawText("›", batX, y, paint)
      }
      val balls = b.optInt("balls").toString()
      text(18f, normal, muted, Paint.Align.RIGHT)
      val ballsW = paint.measureText(balls)
      canvas.drawText(balls, batX + batW - 6f, y, paint)
      val runs = b.optInt("runs").toString()
      text(24f, heavy, ink, Paint.Align.RIGHT)
      canvas.drawText(runs, batX + batW - 12f - ballsW, y, paint)
      val figW = paint.measureText(runs) + ballsW + 10f
      text(22f, if (onStrike) heavy else normal, ink)
      canvas.drawText(fit(b.optString("name").uppercase(), batW - figW - 36f), batX + 22f, y, paint)
    }

    // Black centre block: team v team, the big score, the overs.
    fill(Color.rgb(17, 19, 24))
    canvas.drawRect(centreX, y0, centreX + centreW, y0 + barH, paint)
    text(15f, heavy, Color.rgb(185, 190, 201))
    canvas.drawText("${(team?.optString("short") ?: "").uppercase()} v ${m.optString("opponent").uppercase()}", centreX + 16f, y0 + 24f, paint)
    text(46f, heavy, Color.WHITE)
    canvas.drawText(m.optString("score"), centreX + 16f, y0 + 62f, paint)
    text(22f, heavy, Color.WHITE, Paint.Align.RIGHT)
    canvas.drawText(m.optString("overs").substringBefore(" / "), centreX + centreW - 16f, y0 + 62f, paint)

    // Bowler + this over, right of the centre block.
    val bx = centreX + centreW + 18f
    val bowler = m.optJSONObject("bowler")
    val bowlerName = (if (bowler != null) bowler.optString("name") else m.optString("opponent")).uppercase()
    val figures = (bowler?.optString("figures") ?: "").replace("(", "").replace(")", "")
    text(19f, heavy, accent)
    val figW = if (figures.isNotEmpty()) paint.measureText(figures) + 10f else 0f
    text(19f, heavy, ink)
    val shown = fit(bowlerName, w - (bx - x0) - 110f - figW)
    canvas.drawText(shown, bx, y0 + 30f, paint)
    if (figures.isNotEmpty()) {
      val nameW = paint.measureText(shown)
      text(19f, heavy, accent)
      canvas.drawText(figures, bx + nameW + 10f, y0 + 30f, paint)
    }
    var cx = bx
    val chips = m.optJSONArray("chips")
    val n = chips?.length() ?: 0
    val from = max(0, n - 6)
    for (i in from until n) {
      val size = if (i == n - 1) 32f else 30f
      cx += chip(chips!!.getJSONObject(i), cx, y0 + 44f - (size - 30f) / 2f, size) + 6f
    }

    badge(x0 + w - 46f, oppColour, m.optString("opponent"), "BOWLING")
    canvas.restore()

    // Orange line under the centre block only, hanging below the bar like the photo.
    if (bugStrip.isNotBlank()) {
      fill(accent)
      canvas.drawRect(centreX, y0 + barH, centreX + centreW, y0 + barH + stripH, paint)
      text(16f, heavy, readableOn(accent))
      canvas.drawText(fit(bugStrip, centreW - 28f), centreX + 14f, y0 + barH + stripH / 2 + 6f, paint)
    }
  }

  /** Upright stream (720 wide): team + score + this over on top, batters and bowler below, strip under. */
  private fun drawTall(m: JSONObject) {
    val p = m.optJSONObject("palette") ?: return
    val bg = color(p.optString("bg"), Color.BLACK)
    val panel = color(p.optString("panel"), Color.DKGRAY)
    val ink = color(p.optString("text"))
    val muted = color(p.optString("muted"), Color.LTGRAY)
    val accent = color(p.optString("accent"), Color.YELLOW)
    val strip = m.optJSONArray("strip")
    val stripCount = strip?.length() ?: 0
    val corner = 8f

    val x0 = 20f
    val w = W - 40f
    val topH = 70f
    val lowH = 74f
    val barH = topH + lowH
    val stripH = if (stripCount > 0) 30f else 0f
    val y0 = H - 40f - stripH - barH
    val bar = RectF(x0, y0, x0 + w, y0 + barH)

    fill(bg)
    paint.setShadowLayer(22f, 0f, 4f, Color.argb(115, 0, 0, 0))
    canvas.drawRoundRect(bar, corner, corner, paint)
    paint.clearShadowLayer()
    canvas.save()
    canvas.clipPath(Path().apply { addRoundRect(bar, corner, corner, Path.Direction.CW) })

    // Top row: slanted team block, score, this over
    val team = m.optJSONObject("team")
    val teamColour = color(team?.optString("colour"), Color.RED)
    val teamW = 104f
    fill(teamColour)
    canvas.drawPath(Path().apply {
      moveTo(x0, y0)
      lineTo(x0 + teamW, y0)
      lineTo(x0 + teamW - SLANT, y0 + topH)
      lineTo(x0, y0 + topH)
      close()
    }, paint)
    val tallLogo = logoBitmap(team?.optString("logo"))
    if (tallLogo != null) drawLogo(tallLogo, x0 + (teamW - SLANT) / 2, y0 + topH / 2, 22f)
    else {
      text(30f, heavyItalic, readableOn(teamColour), Paint.Align.CENTER)
      canvas.drawText((team?.optString("short") ?: "").uppercase(), x0 + (teamW - SLANT) / 2, y0 + topH / 2 + 11f, paint)
    }

    val sx = x0 + teamW + 10f
    val score = m.optString("score")
    text(40f, heavy, ink)
    canvas.drawText(score, sx, y0 + 42f, paint)
    val scoreW = paint.measureText(score)
    text(15f, heavy, muted)
    canvas.drawText("${m.optString("overs")} OV", sx, y0 + 62f, paint)

    val chips = m.optJSONArray("chips")
    val n = chips?.length() ?: 0
    val from = max(0, n - 6)
    var chipsW = 0f
    for (i in from until n) chipsW += chipWidth(chips!!.getJSONObject(i), if (i == n - 1) 28f else 26f) + 5f
    var cx = max(sx + scoreW + 16f, x0 + w - 12f - chipsW)
    for (i in from until n) {
      val size = if (i == n - 1) 28f else 26f
      cx += chip(chips!!.getJSONObject(i), cx, y0 + topH / 2 - size / 2, size) + 5f
    }

    // Lower row on the panel: two batters left, bowler right
    val ly = y0 + topH
    fill(panel)
    canvas.drawRect(x0, ly, x0 + w, ly + lowH, paint)
    val batW = w * 0.6f
    val batters = m.optJSONArray("batters")
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      val y = ly + 30f + i * 28f
      val onStrike = b.optBoolean("onStrike")
      if (onStrike) {
        fill(accent)
        canvas.drawRect(x0 + 10f, y - 17f, x0 + 14f, y + 4f, paint)
      }
      val fig = "${b.optInt("runs")} (${b.optInt("balls")})"
      text(19f, heavy, ink, Paint.Align.RIGHT)
      canvas.drawText(fig, x0 + batW - 10f, y, paint)
      val figW = paint.measureText(fig)
      text(19f, if (onStrike) heavy else normal, ink)
      canvas.drawText(fit(b.optString("name").uppercase(), batW - figW - 40f), x0 + 22f, y, paint)
    }
    val bx = x0 + batW + 12f
    fill(bg)
    canvas.drawRect(x0 + batW, ly + 10f, x0 + batW + 1.5f, ly + lowH - 10f, paint)
    val bowler = m.optJSONObject("bowler")
    text(17f, heavy, ink)
    val bowlerName = (if (bowler != null) bowler.optString("name") else m.optString("opponent")).uppercase()
    canvas.drawText(fit(bowlerName, w - batW - 24f), bx, ly + 30f, paint)
    if (bowler != null) {
      text(19f, heavy, accent)
      canvas.drawText(bowler.optString("figures"), bx, ly + 58f, paint)
    }

    fill(teamColour)
    canvas.drawRect(x0, y0, x0 + w, y0 + 4f, paint)
    canvas.restore()

    drawStrip(strip, stripCount, x0, y0 + barH + 6f, stripH - 6f, w, bg, panel, ink, accent)
  }

  /** The information strip; on a narrow frame only what fits is shown, most important first. */
  private fun drawStrip(
    strip: org.json.JSONArray?,
    count: Int,
    x0: Float,
    sy: Float,
    h: Float,
    maxW: Float,
    bg: Int,
    panel: Int,
    ink: Int,
    accent: Int,
  ) {
    if (count == 0 || strip == null) return
    text(17f, heavy, ink)
    val widths = FloatArray(count) { paint.measureText(strip.getJSONObject(it).optString("text")) + 28f }
    var shown = count
    while (shown > 1 && widths.take(shown).sum() > maxW) shown--
    fill(bg)
    canvas.drawRoundRect(RectF(x0, sy, x0 + widths.take(shown).sum(), sy + h), 4f, 4f, paint)
    var sx = x0
    var prevHot = false
    for (i in 0 until shown) {
      val s = strip.getJSONObject(i)
      val hot = s.optBoolean("hot")
      val sw = widths[i]
      if (hot) {
        fill(accent)
        canvas.drawRect(sx, sy, sx + sw, sy + h, paint)
      } else if (i > 0 && !prevHot) {
        fill(panel)
        canvas.drawRect(sx, sy + 5f, sx + 1.5f, sy + h - 5f, paint)
      }
      text(17f, heavy, if (hot) readableOn(accent) else ink)
      canvas.drawText(s.optString("text"), sx + 14f, sy + h / 2f + 6f, paint)
      sx += sw
      prevHot = hot
    }
  }

  private fun drawWide(m: JSONObject) {
    val p = m.optJSONObject("palette") ?: return
    val bg = color(p.optString("bg"), Color.BLACK)
    val panel = color(p.optString("panel"), Color.DKGRAY)
    val ink = color(p.optString("text"))
    val muted = color(p.optString("muted"), Color.LTGRAY)
    val accent = color(p.optString("accent"), Color.YELLOW)
    val strip = m.optJSONArray("strip")
    val stripCount = strip?.length() ?: 0
    val corner = min(m.optDouble("corner", 8.0).toFloat(), 8f)

    val barH = 84f
    val stripH = if (stripCount > 0) 30f else 0f
    val x0 = 40f
    val w = W - 80f
    val y0 = H - 28f - stripH - barH
    val bar = RectF(x0, y0, x0 + w, y0 + barH)

    // Shadow + background
    fill(bg)
    paint.setShadowLayer(22f, 0f, 4f, Color.argb(115, 0, 0, 0))
    canvas.drawRoundRect(bar, corner, corner, paint)
    paint.clearShadowLayer()

    canvas.save()
    val clip = Path().apply { addRoundRect(bar, corner, corner, Path.Direction.CW) }
    canvas.clipPath(clip)

    // Team block with a slanted right edge
    val team = m.optJSONObject("team")
    val teamColour = color(team?.optString("colour"), Color.RED)
    val teamW = 132f
    fill(teamColour)
    val slant = Path().apply {
      moveTo(x0, y0)
      lineTo(x0 + teamW, y0)
      lineTo(x0 + teamW - SLANT, y0 + barH)
      lineTo(x0, y0 + barH)
      close()
    }
    canvas.drawPath(slant, paint)
    val wideLogo = logoBitmap(team?.optString("logo"))
    if (wideLogo != null) drawLogo(wideLogo, x0 + (teamW - SLANT) / 2, y0 + barH / 2, 26f)
    else {
      text(36f, heavyItalic, readableOn(teamColour), Paint.Align.CENTER)
      canvas.drawText((team?.optString("short") ?: "").uppercase(), x0 + (teamW - SLANT) / 2, y0 + barH / 2 + 13f, paint)
    }

    // Score and overs
    var x = x0 + teamW + 14f
    val score = m.optString("score")
    text(48f, heavy, ink)
    canvas.drawText(score, x, y0 + 50f, paint)
    val scoreW = paint.measureText(score)
    text(17f, heavy, muted)
    val overs = "${m.optString("overs")} OV · v ${m.optString("opponent").uppercase()}"
    canvas.drawText(overs, x, y0 + 72f, paint)
    x += max(scoreW, paint.measureText(overs)) + 26f

    // Batters panel
    val bowlerW = 340f
    val batW = x0 + w - bowlerW - x
    fill(panel)
    canvas.drawRect(x, y0, x + batW, y0 + barH, paint)
    val batters = m.optJSONArray("batters")
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      val y = y0 + 34f + i * 30f
      val onStrike = b.optBoolean("onStrike")
      if (onStrike) {
        fill(accent)
        canvas.drawRect(x + 12f, y - 19f, x + 16f, y + 5f, paint)
      }
      val balls = b.optInt("balls").toString()
      text(18f, normal, muted, Paint.Align.RIGHT)
      val ballsW = paint.measureText(balls)
      canvas.drawText(balls, x + batW - 16f, y, paint)
      val runs = b.optInt("runs").toString()
      text(24f, heavy, ink, Paint.Align.RIGHT)
      canvas.drawText(runs, x + batW - 22f - ballsW, y, paint)
      val figW = paint.measureText(runs) + ballsW + 10f
      text(22f, if (onStrike) heavy else normal, ink)
      canvas.drawText(fit(b.optString("name").uppercase(), batW - figW - 50f), x + 26f, y, paint)
    }

    // Bowler + this over
    val bx = x0 + w - bowlerW + 18f
    val bowler = m.optJSONObject("bowler")
    val bowlerName = (if (bowler != null) bowler.optString("name") else m.optString("opponent")).uppercase()
    val figures = bowler?.optString("figures") ?: ""
    text(19f, heavy, accent)
    val figW = if (figures.isNotEmpty()) paint.measureText(figures) + 10f else 0f
    text(19f, heavy, ink)
    val shown = fit(bowlerName, bowlerW - 36f - figW)
    canvas.drawText(shown, bx, y0 + 30f, paint)
    if (figures.isNotEmpty()) {
      val nameW = paint.measureText(shown)
      text(19f, heavy, accent)
      canvas.drawText(figures, bx + nameW + 10f, y0 + 30f, paint)
    }
    var cx = bx
    val chips = m.optJSONArray("chips")
    val n = chips?.length() ?: 0
    val from = max(0, n - 8)
    for (i in from until n) {
      val size = if (i == n - 1) 32f else 30f
      cx += chip(chips!!.getJSONObject(i), cx, y0 + 44f - (size - 30f) / 2f, size) + 6f
    }

    // Light from above, team colour along the top edge
    paint.reset()
    paint.shader = LinearGradient(
      0f, y0, 0f, y0 + barH,
      intArrayOf(Color.argb(26, 255, 255, 255), Color.argb(0, 255, 255, 255), Color.argb(46, 0, 0, 0)),
      floatArrayOf(0f, 0.5f, 1f),
      Shader.TileMode.CLAMP,
    )
    canvas.drawRect(bar, paint)
    paint.shader = null
    fill(teamColour)
    canvas.drawRect(x0, y0, x0 + w, y0 + 4f, paint)
    canvas.restore()

    drawStrip(strip, stripCount, x0, y0 + barH + 6f, stripH - 6f, w, bg, panel, ink, accent)
  }

  private fun chipWidth(c: JSONObject, size: Float): Float {
    text(size * 0.5f, heavy, Color.WHITE, Paint.Align.CENTER)
    return max(size, paint.measureText(c.optString("label")) + size * 0.5f)
  }

  private fun chip(c: JSONObject, x: Float, y: Float, size: Float): Float {
    val label = c.optString("label")
    text(size * 0.5f, heavy, color(c.optString("fg")), Paint.Align.CENTER)
    val w = max(size, paint.measureText(label) + size * 0.5f)
    val r = RectF(x, y, x + w, y + size)
    val bg = c.optString("bg")
    if (bg != "transparent") {
      fill(color(bg))
      canvas.drawRoundRect(r, size / 2, size / 2, paint)
    }
    val border = c.optString("border", "")
    if (border.isNotBlank() && border != "null") {
      fill(color(border))
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = 2f
      canvas.drawRoundRect(r, size / 2, size / 2, paint)
    }
    text(size * 0.5f, heavy, color(c.optString("fg")), Paint.Align.CENTER)
    canvas.drawText(label, x + w / 2, y + size / 2 + size * 0.18f, paint)
    return w
  }

  private fun easeOut(t: Float) = 1f - (1f - t).pow(3)
  private fun easeIn(t: Float) = t.pow(3)

  /** Full-width sweep: accent stripe and colour band in from the left, hold with a glint, out right. */
  private fun drawCelebration(c: Celebration) {
    val t = c.t
    val inEnd = 0.16f
    val outStart = 0.84f
    val w = W.toFloat()
    val offset = when {
      t < inEnd -> -w * (1f - easeOut(t / inEnd))
      t > outStart -> w * easeIn((t - outStart) / (1f - outStart))
      else -> 0f
    }
    val lag = if (t < inEnd) -w * (1f - easeOut(min(1f, t / (inEnd * 0.8f)))) else offset
    val cy = H * (if (tall) 0.45f else 0.4f)
    val h = if (tall) 130f else 150f
    val colour = color(c.colour, Color.BLUE)
    val accent = color(c.accent, Color.YELLOW)

    fill(accent)
    paint.alpha = 242
    canvas.drawPath(Path().apply {
      moveTo(lag - 10f, cy - h / 2 - 10f)
      lineTo(lag + w + 30f, cy - h / 2 - 10f)
      lineTo(lag + w - 30f, cy + h / 2 + 10f)
      lineTo(lag - 70f, cy + h / 2 + 10f)
      close()
    }, paint)

    fill(colour)
    paint.setShadowLayer(30f, 0f, 6f, Color.argb(115, 0, 0, 0))
    canvas.drawPath(Path().apply {
      moveTo(offset - 20f, cy - h / 2)
      lineTo(offset + w + 100f, cy - h / 2)
      lineTo(offset + w + 20f, cy + h / 2)
      lineTo(offset - 100f, cy + h / 2)
      close()
    }, paint)
    paint.clearShadowLayer()

    if (t > inEnd && t < outStart) {
      val g = (t - inEnd) / (outStart - inEnd)
      val gx = offset - 200f + g * (w + 400f)
      paint.reset()
      paint.shader = LinearGradient(
        gx - 120f, 0f, gx + 120f, 0f,
        intArrayOf(Color.argb(0, 255, 255, 255), Color.argb(56, 255, 255, 255), Color.argb(0, 255, 255, 255)),
        null,
        Shader.TileMode.CLAMP,
      )
      canvas.drawRect(offset, cy - h / 2, offset + w, cy + h / 2, paint)
      paint.shader = null
    }

    val ink = readableOn(colour)
    val hasSub = c.sub.isNotBlank()
    text(if (tall) 84f else 104f, heavyItalic, ink, Paint.Align.CENTER)
    canvas.drawText(c.label, offset + w / 2, cy + 36f - (if (hasSub) 14f else 0f), paint)
    if (hasSub) {
      text(if (tall) 22f else 26f, heavy, ink, Paint.Align.CENTER)
      paint.alpha = 235
      canvas.drawText(c.sub, offset + w / 2, cy + 59f, paint)
    }
  }
}
