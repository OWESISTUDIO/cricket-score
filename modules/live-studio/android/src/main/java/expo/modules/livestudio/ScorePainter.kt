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
import org.json.JSONArray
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

  /** How far through the bowler-change highlight this frame is (0..1), or -1 when the
   * bowler has not just changed. Set by the view, which watches the model's bowler. */
  private var bowlerT = -1f

  fun paint(model: JSONObject?, celebration: Celebration?, image: Bitmap? = null, stinger: Stinger? = null, moment: MomentFrame? = null, connectionBreak: Boolean = false, bowlerT: Float = -1f) {
    this.bowlerT = bowlerT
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
    if (!tall) {
      when (m.optString("layout")) {
        "tvbug" -> { drawTvBug(m); return }
        "probug" -> { drawProBug(m); return }
        "glassleague" -> { drawGlassLeague(m); return }
        "grand" -> { drawGrand(m); return }
      }
    }
    if (tall) drawTall(m) else drawWide(m)
  }

  /** A model string that may be JSON null (venue, the rates): null and "" both read as absent. */
  private fun optStr(m: JSONObject, key: String): String? {
    if (m.isNull(key)) return null
    val s = m.optString(key, "")
    return if (s.isEmpty() || s == "null") null else s
  }

  /**
   * CSS colours from the TS palettes: rgba() included (the glass designs), which
   * Color.parseColor cannot read. Plain hex goes through the usual parser.
   */
  private fun colorCss(hex: String?, fallback: Int): Int {
    val s = hex?.trim().orEmpty()
    if (s.startsWith("rgba")) {
      val parts = s.removePrefix("rgba(").removeSuffix(")").split(",").map { it.trim() }
      if (parts.size == 4) {
        val r = parts[0].toIntOrNull()
        val g = parts[1].toIntOrNull()
        val b = parts[2].toIntOrNull()
        val a = parts[3].toFloatOrNull()
        if (r != null && g != null && b != null && a != null) {
          return Color.argb((a * 255).toInt().coerceIn(0, 255), r.coerceIn(0, 255), g.coerceIn(0, 255), b.coerceIn(0, 255))
        }
      }
      return fallback
    }
    return color(s, fallback)
  }

  /**
   * One ball of this over as a disc in the design's own colours: the palette's blue for
   * a four, its purple for a six, red for a wicket, gold for an extra, deep blue (or
   * translucent white on glass) for a plain ball; the latest ball gets a pale ring.
   */
  private fun ballDisc(c: JSONObject, cx: Float, cy: Float, r: Float, ring: Boolean, plain: Int, p: JSONObject) {
    val kind = c.optString("kind")
    val bgc = when (kind) {
      "four" -> color(p.optString("four"), Color.rgb(37, 99, 168))
      "six" -> color(p.optString("six"), Color.rgb(126, 63, 216))
      "wicket" -> color(p.optString("wicket"), Color.rgb(215, 38, 61))
      "extra" -> color(p.optString("accent"), Color.rgb(255, 201, 60))
      else -> plain
    }
    fill(bgc)
    canvas.drawCircle(cx, cy, r, paint)
    if (ring) {
      paint.reset()
      paint.isAntiAlias = true
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = 2f
      paint.color = Color.argb(140, 255, 255, 255)
      canvas.drawCircle(cx, cy, r - 1f, paint)
    }
    text(r * 0.92f, heavy, if (kind == "extra") readableOn(bgc) else Color.WHITE, Paint.Align.CENTER)
    canvas.drawText(c.optString("label"), cx, cy + r * 0.33f, paint)
  }

  /**
   * A team's disc for the glass and grand designs: the gallery logo in its white circle
   * when there is one, else the colour chip with the short name; either way the pale
   * ring the demos draw around it.
   */
  private fun teamDisc(cx: Float, cy: Float, r: Float, colour: Int, short: String, logoPath: String?) {
    val bmp = logoBitmap(logoPath)
    if (bmp != null) drawLogo(bmp, cx, cy, r) else {
      fill(colour)
      canvas.drawCircle(cx, cy, r, paint)
      text(r * 0.62f, heavy, readableOn(colour), Paint.Align.CENTER)
      canvas.drawText(fit(short.uppercase(), r * 1.66f), cx, cy + r * 0.22f, paint)
    }
    paint.reset()
    paint.isAntiAlias = true
    paint.style = Paint.Style.STROKE
    paint.strokeWidth = 3f
    paint.color = Color.argb(217, 255, 255, 255)
    canvas.drawCircle(cx, cy, r + 2f, paint)
  }

  /** Width of one strip fact ("CRR 8.00") drawn by drawFact at the given size. */
  private fun factW(s: String, size: Float): Float {
    text(size, heavy, Color.WHITE)
    var w = paint.measureText(s.substringBefore(' ').uppercase())
    if (s.contains(' ')) w += paint.measureText(" " + s.substringAfter(' '))
    return w
  }

  /**
   * The rotating broadcast facts for this frame: the model's `facts` list (built by the
   * app's score model, in show order) windowed by the wall clock — `slots` at a time,
   * a new window every four seconds, the same order and timing as the app's own bar.
   * An urgent fact (a wicket has just fallen, a free hit is live) holds the window on
   * itself. Null when the model carries no facts, so callers fall back to the strip.
   */
  private fun rotFacts(m: JSONObject, slots: Int): JSONArray? {
    val facts = m.optJSONArray("facts") ?: return null
    val n = facts.length()
    if (n == 0) return null
    if (n <= slots) return facts
    var start = ((System.currentTimeMillis() / 4000L) * slots % n).toInt()
    for (i in 0 until n) {
      if (facts.getJSONObject(i).optBoolean("urgent")) {
        start = i
        break
      }
    }
    val out = JSONArray()
    for (i in 0 until slots) out.put(facts.getJSONObject((start + i) % n))
    return out
  }

  /** A strip-shaped view of a fact window, for the generic bars: hot on the chase
   * equation and on anything urgent, as the app's strip renders them. */
  private fun factsAsStrip(m: JSONObject, slots: Int): JSONArray? {
    val win = rotFacts(m, slots) ?: return null
    val out = JSONArray()
    for (i in 0 until win.length()) {
      val f = win.getJSONObject(i)
      out.put(JSONObject().put("text", f.optString("text")).put("hot", f.optString("key") == "need" || f.optBoolean("urgent")))
    }
    return out
  }

  /**
   * The bowler-change highlight behind a bowler's name: an accent wash that fades as
   * the change settles. The caller also offsets the name itself by (1 - t) while it
   * runs. Nothing is drawn once the change is a moment old (t outside 0..1).
   */
  private fun bowlerPulse(x: Float, y: Float, w: Float, h: Float, accent: Int) {
    val t = bowlerT
    if (t < 0f || t >= 1f) return
    fill(Color.argb(((1f - t) * 110).toInt(), Color.red(accent), Color.green(accent), Color.blue(accent)))
    canvas.drawRoundRect(RectF(x, y, x + w, y + h), 5f, 5f, paint)
  }

  /** One strip fact with its label pale and its value in the second colour. */
  private fun drawFact(s: String, x: Float, y: Float, size: Float, labelC: Int, valueC: Int) {
    val head = s.substringBefore(' ').uppercase()
    text(size, heavy, labelC)
    canvas.drawText(head, x, y, paint)
    if (s.contains(' ')) {
      val hw = paint.measureText(head)
      text(size, heavy, valueC)
      canvas.drawText(" " + s.substringAfter(' '), x + hw, y, paint)
    }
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
    val vSlide = if (bowlerT >= 0f && bowlerT < 1f) (1f - bowlerT) * 26f else 0f
    bowlerPulse(bx - 6f + vSlide, y0 + 8f, w - (bx - x0) - 104f, 30f, accent)
    text(19f, heavy, accent)
    val figW = if (figures.isNotEmpty()) paint.measureText(figures) + 10f else 0f
    text(19f, heavy, ink)
    val shown = fit(bowlerName, w - (bx - x0) - 110f - figW)
    canvas.drawText(shown, bx + vSlide, y0 + 30f, paint)
    if (figures.isNotEmpty()) {
      val nameW = paint.measureText(shown)
      text(19f, heavy, accent)
      canvas.drawText(figures, bx + vSlide + nameW + 10f, y0 + 30f, paint)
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

  /**
   * Pro Bug: a compact bug at the bottom-left — the batting side's colour block with a
   * slanted seam (short name, the big score, overs and the other side's name), a navy
   * batters segment, the bowler and this over on deeper navy, a thin gold line on top
   * and the rates as dark chips underneath. Flat — no gradients, no shadows.
   */
  private fun drawProBug(m: JSONObject) {
    val p = m.optJSONObject("palette") ?: return
    val bg = colorCss(p.optString("bg"), Color.rgb(16, 27, 58))
    val accent = color(p.optString("accent"), Color.rgb(255, 201, 60))
    val team = m.optJSONObject("team")
    val teamColour = color(team?.optString("colour"), Color.RED)
    val teamInk = readableOn(teamColour)
    val strip = m.optJSONArray("strip")
    val stripCount = strip?.length() ?: 0
    val subH = if (stripCount > 0 || (m.optJSONArray("facts")?.length() ?: 0) > 0) 24f else 0f
    val barH = 92f
    val x0 = 36f
    val y0 = H - 12f - subH - barH

    val scoreText = m.optString("score").replace('-', '/')
    val oversLine = "${m.optString("overs").substringBefore(" / ")} OV v ${(optStr(m, "opponentName") ?: m.optString("opponent")).uppercase()}"
    text(30f, heavy, teamInk)
    val shortW = paint.measureText((team?.optString("short") ?: "").uppercase())
    text(40f, heavy, teamInk)
    val scoreW = paint.measureText(scoreText)
    text(13f, heavy, teamInk)
    val oversW = paint.measureText(oversLine)
    val teamW = 18f + shortW + 16f + max(scoreW, oversW) + 30f

    // Batters segment width: the name column plus runs and balls at their drawn sizes.
    val batters = m.optJSONArray("batters")
    var nameW = 0f
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      text(20f, heavy, Color.WHITE)
      nameW = max(nameW, paint.measureText(b.optString("name").uppercase()) + if (b.optBoolean("onStrike")) 14f else 0f)
    }
    val batW = max(252f, nameW + 90f)
    // Bowler segment: the wider of the bowler row and the this-over row.
    val bowler = m.optJSONObject("bowler")
    val bowlerName = (bowler?.optString("name") ?: optStr(m, "opponentName") ?: "").uppercase()
    val figures = bowler?.optString("figures") ?: ""
    text(18f, heavy, Color.WHITE)
    var bowlW = paint.measureText(bowlerName)
    if (figures.isNotEmpty()) {
      text(19f, heavy, accent)
      bowlW += 14f + paint.measureText(figures)
    }
    text(12f, heavy, Color.WHITE)
    val labelW = paint.measureText("THIS OVER")
    val chips = m.optJSONArray("chips")
    val n = chips?.length() ?: 0
    val shown = min(n, 6)
    bowlW = max(bowlW, labelW + 12f + shown * 30f)
    bowlW = max(238f, bowlW + 30f)

    val batX = x0 + teamW - 14f
    val bowlX = batX + batW
    val totalW = teamW - 14f + batW + bowlW

    // Segments (the batters rect tucks under the team block's slanted edge).
    fill(bg)
    canvas.drawRect(batX, y0, bowlX, y0 + barH, paint)
    fill(Color.rgb(11, 20, 46))
    canvas.drawRect(bowlX, y0, x0 + totalW, y0 + barH, paint)
    fill(teamColour)
    canvas.drawPath(Path().apply {
      moveTo(x0, y0)
      lineTo(x0 + teamW, y0)
      lineTo(x0 + teamW - 14f, y0 + barH)
      lineTo(x0, y0 + barH)
      close()
    }, paint)
    fill(accent)
    canvas.drawRect(x0, y0, x0 + totalW, y0 + 3f, paint)
    fill(Color.argb(36, 255, 255, 255))
    canvas.drawRect(bowlX, y0, bowlX + 1.5f, y0 + barH, paint)

    // Team block texts.
    text(30f, heavy, teamInk)
    canvas.drawText((team?.optString("short") ?: "").uppercase(), x0 + 18f, y0 + 58f, paint)
    val sx = x0 + 18f + shortW + 16f
    text(40f, heavy, teamInk)
    canvas.drawText(scoreText, sx, y0 + 52f, paint)
    text(13f, heavy, Color.argb(209, Color.red(teamInk), Color.green(teamInk), Color.blue(teamInk)))
    canvas.drawText(oversLine, sx, y0 + 74f, paint)

    // Batters.
    val batRight = bowlX - 16f
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      val y = y0 + 38f + i * 30f
      val onStrike = b.optBoolean("onStrike")
      val balls = b.optInt("balls").toString()
      text(15f, normal, color(p.optString("muted"), Color.LTGRAY), Paint.Align.RIGHT)
      val bw = paint.measureText(balls)
      canvas.drawText(balls, batRight, y, paint)
      val runs = b.optInt("runs").toString()
      text(21f, heavy, Color.WHITE, Paint.Align.RIGHT)
      canvas.drawText(runs, batRight - 8f - bw, y, paint)
      val figW = paint.measureText(runs) + bw + 14f
      text(20f, if (onStrike) heavy else normal, if (onStrike) Color.WHITE else Color.rgb(199, 210, 228))
      val nm = fit(b.optString("name").uppercase(), batW - figW - 24f)
      canvas.drawText(nm, batX + 20f, y, paint)
      if (onStrike) {
        val nw = paint.measureText(nm)
        text(20f, heavy, accent)
        canvas.drawText("*", batX + 20f + nw + 4f, y, paint)
      }
    }

    // Bowler + this over. A just-changed bowler slides in over a fading accent wash.
    val bSlide = if (bowlerT >= 0f && bowlerT < 1f) (1f - bowlerT) * 26f else 0f
    bowlerPulse(bowlX + 10f + bSlide, y0 + 12f, bowlW - 20f, 34f, accent)
    text(19f, heavy, accent, Paint.Align.RIGHT)
    val figW2 = if (figures.isNotEmpty()) paint.measureText(figures) else 0f
    if (figures.isNotEmpty()) canvas.drawText(figures, x0 + totalW - 14f, y0 + 36f, paint)
    text(18f, heavy, Color.rgb(232, 238, 248))
    canvas.drawText(fit(bowlerName, bowlW - 44f - figW2), bowlX + 16f + bSlide, y0 + 36f, paint)
    text(12f, heavy, Color.rgb(143, 163, 196))
    canvas.drawText("THIS OVER", bowlX + 16f, y0 + 70f, paint)
    var cx = bowlX + 16f + labelW + 12f + 12f
    val from = max(0, n - shown)
    for (i in from until n) {
      ballDisc(chips!!.getJSONObject(i), cx, y0 + 66f, 12f, i == n - 1, Color.rgb(34, 51, 92), p)
      cx += 30f
    }

    // Rate chips underneath: the rotating facts when the model carries them, else the strip.
    val chipFacts = rotFacts(m, 3) ?: strip
    val chipCount = chipFacts?.length() ?: 0
    if (chipCount > 0 && chipFacts != null) {
      var fx = x0
      val sy = y0 + barH + 6f
      for (i in 0 until min(3, chipCount)) {
        val t = chipFacts.getJSONObject(i).optString("text")
        val wChip = factW(t, 13f) + 16f
        fill(Color.argb(209, 10, 16, 34))
        canvas.drawRoundRect(RectF(fx, sy, fx + wChip, sy + 18f), 3f, 3f, paint)
        drawFact(t, fx + 8f, sy + 13.5f, 13f, Color.rgb(232, 238, 248), accent)
        fx += wChip + 6f
      }
    }
  }

  /**
   * Glass League: one full-width dark-glass bar, rounded, with ringed team discs, a
   * huge score, the batters in the middle, the fielding side and the bowler on the
   * right, and the rates and match title as pills along the bottom. FAISAL asked for
   * it slimmer than the first demo, so the vertical padding is trimmed (10 at the top
   * and bottom, the pills hugging the row above) while the content keeps its size.
   * Flat — no gradients, no shadows.
   */
  private fun drawGlassLeague(m: JSONObject) {
    val p = m.optJSONObject("palette") ?: return
    val bg = colorCss(p.optString("bg"), Color.argb(199, 9, 15, 33))
    val panel = colorCss(p.optString("panel"), Color.argb(23, 255, 255, 255))
    val ink = color(p.optString("text"))
    val muted = color(p.optString("muted"), Color.LTGRAY)
    val accent = color(p.optString("accent"), Color.rgb(255, 201, 60))
    val team = m.optJSONObject("team")
    val teamColour = color(team?.optString("colour"), Color.RED)
    val oppColour = color(m.optString("opponentColour"), Color.RED)
    val strip = m.optJSONArray("strip")
    val stripCount = strip?.length() ?: 0
    val title = optStr(m, "title") ?: ""
    val hasPills = stripCount > 0 || (m.optJSONArray("facts")?.length() ?: 0) > 0 || title.isNotBlank()

    val padX = 30f
    val padTop = 10f
    val contentH = 96f
    val pillsH = if (hasPills) 43f else 0f
    val totalH = padTop + contentH + pillsH + 10f
    val x0 = 28f
    val w = W - 56f
    val y0 = H - 30f - totalH
    val top = y0 + padTop

    fill(bg)
    canvas.drawRoundRect(RectF(x0, y0, x0 + w, y0 + totalH), 18f, 18f, paint)
    paint.reset()
    paint.isAntiAlias = true
    paint.style = Paint.Style.STROKE
    paint.strokeWidth = 1f
    paint.color = Color.argb(33, 255, 255, 255)
    canvas.drawRoundRect(RectF(x0, y0, x0 + w, y0 + totalH), 18f, 18f, paint)

    // Batting disc + name + huge score.
    val cy = top + 48f
    teamDisc(x0 + padX + 31f, cy, 31f, teamColour, team?.optString("short") ?: "", team?.optString("logo"))
    val scoreX = x0 + padX + 62f + 20f
    text(14f, heavy, Color.rgb(185, 199, 222))
    paint.letterSpacing = 0.12f
    canvas.drawText(fit((team?.optString("name") ?: "").uppercase(), 300f), scoreX, top + 22f, paint)
    val scoreText = m.optString("score").replace('-', '/')
    text(54f, heavy, ink)
    canvas.drawText(scoreText, scoreX, top + 76f, paint)
    val scoreW = paint.measureText(scoreText)
    val oversPart = "${m.optString("overs").substringBefore(" / ")} ov"
    text(20f, heavy, muted)
    canvas.drawText(oversPart, scoreX + scoreW + 10f, top + 76f, paint)
    val oversW = paint.measureText(oversPart)

    // Batters.
    val batters = m.optJSONArray("batters")
    var nameW = 0f
    var runsW = 0f
    var ballsW = 0f
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      text(19f, heavy, Color.WHITE)
      nameW = max(nameW, paint.measureText(b.optString("name").uppercase()) + if (b.optBoolean("onStrike")) 14f else 0f)
      text(20f, heavy, Color.WHITE)
      runsW = max(runsW, paint.measureText(b.optInt("runs").toString()))
      text(14f, normal, Color.WHITE)
      ballsW = max(ballsW, paint.measureText("(${b.optInt("balls")})"))
    }
    val batsX = scoreX + scoreW + oversW + 10f + 64f
    val batsRight = batsX + nameW + 10f + runsW + 8f + ballsW
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      val y = top + 38f + i * 32f
      val onStrike = b.optBoolean("onStrike")
      text(14f, normal, Color.rgb(147, 166, 196), Paint.Align.RIGHT)
      canvas.drawText("(${b.optInt("balls")})", batsRight, y, paint)
      text(20f, heavy, Color.WHITE, Paint.Align.RIGHT)
      canvas.drawText(b.optInt("runs").toString(), batsRight - ballsW - 8f, y, paint)
      text(19f, if (onStrike) heavy else normal, if (onStrike) Color.WHITE else Color.rgb(199, 210, 228))
      val nm = fit(b.optString("name").uppercase(), nameW)
      canvas.drawText(nm, batsX, y, paint)
      if (onStrike) {
        val nw = paint.measureText(nm)
        text(19f, heavy, accent)
        canvas.drawText("*", batsX + nw + 4f, y, paint)
      }
    }

    // Bowler block (right) — sized first so the fielding block can sit left of it.
    val bowler = m.optJSONObject("bowler")
    val bowlerName = (bowler?.optString("name") ?: optStr(m, "opponentName") ?: "").uppercase()
    val figures = (bowler?.optString("figures") ?: "").replace(")", " ov)")
    val chips = m.optJSONArray("chips")
    val n = chips?.length() ?: 0
    val shown = min(n, 6)
    text(18f, heavy, Color.WHITE)
    var bowlW = paint.measureText(bowlerName)
    if (figures.isNotEmpty()) {
      text(15f, heavy, accent)
      bowlW = max(bowlW, paint.measureText(figures))
    }
    bowlW = max(bowlW, shown * 32f - 6f)
    val bowlX = x0 + w - padX - bowlW
    text(11f, heavy, Color.rgb(126, 146, 180))
    paint.letterSpacing = 0.18f
    canvas.drawText("BOWLING", bowlX, top + 11f, paint)
    val gSlide = if (bowlerT >= 0f && bowlerT < 1f) (1f - bowlerT) * 26f else 0f
    bowlerPulse(bowlX - 6f + gSlide, top + 16f, bowlW + 12f, 46f, accent)
    text(18f, heavy, Color.WHITE)
    canvas.drawText(fit(bowlerName, bowlW), bowlX + gSlide, top + 34f, paint)
    if (figures.isNotEmpty()) {
      text(15f, heavy, accent)
      canvas.drawText(figures, bowlX, top + 55f, paint)
    }
    var cx = bowlX + 13f
    val from = max(0, n - shown)
    for (i in from until n) {
      ballDisc(chips!!.getJSONObject(i), cx, top + 80f, 13f, i == n - 1, Color.argb(41, 255, 255, 255), p)
      cx += 32f
    }

    // Fielding side: name + state right-aligned against its disc, left of the bowler.
    val oppScore = optStr(m, "opponentScore")
    val oppState = if (oppScore != null) "$oppScore (${optStr(m, "opponentOvers") ?: ""})" else "YET TO BAT"
    val vsDiscX = bowlX - 56f - 23f
    teamDisc(vsDiscX, cy, 23f, oppColour, m.optString("opponent"), m.optString("opponentLogo"))
    text(15f, heavy, Color.rgb(185, 199, 222), Paint.Align.RIGHT)
    paint.letterSpacing = 0.08f
    canvas.drawText(fit((optStr(m, "opponentName") ?: "").uppercase(), vsDiscX - batsRight - 40f), vsDiscX - 14f, top + 42f, paint)
    text(13f, heavy, Color.rgb(126, 146, 180), Paint.Align.RIGHT)
    canvas.drawText(oppState, vsDiscX - 14f, top + 62f, paint)

    // Pills along the bottom: the rates, then the match title outlined on the right.
    if (hasPills) {
      val divY = top + contentH + 8f
      fill(Color.argb(26, 255, 255, 255))
      canvas.drawRect(x0 + padX, divY, x0 + w - padX, divY + 1f, paint)
      val py = divY + 8f
      var fx = x0 + padX
      val pillFacts = rotFacts(m, 2) ?: strip
      val pillCount = pillFacts?.length() ?: 0
      if (pillFacts != null) {
        for (i in 0 until min(2, pillCount)) {
          val t = pillFacts.getJSONObject(i).optString("text")
          val pw = factW(t, 13f) + 22f
          fill(panel)
          canvas.drawRoundRect(RectF(fx, py, fx + pw, py + 26f), 13f, 13f, paint)
          drawFact(t, fx + 11f, py + 17.5f, 13f, Color.rgb(220, 230, 245), accent)
          fx += pw + 8f
        }
      }
      if (title.isNotBlank()) {
        text(12.5f, heavy, muted)
        val tw = min(paint.measureText(title.uppercase()), 320f)
        val tx = x0 + w - padX - tw - 22f
        paint.reset()
        paint.isAntiAlias = true
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = 1f
        paint.color = Color.argb(41, 255, 255, 255)
        canvas.drawRoundRect(RectF(tx, py, tx + tw + 22f, py + 26f), 13f, 13f, paint)
        text(12.5f, heavy, muted)
        canvas.drawText(fit(title.uppercase(), 320f), tx + 11f, py + 17f, paint)
      }
    }
  }

  /**
   * Grand Broadcast: the full TV strap, edge to edge in two tiers — the match strip
   * (both teams with their discs, the title and venue centred, a red rule under it)
   * over the play tier (big score and overs, batters, bowler, this over, the rates).
   * Flat — no gradients, no shadows.
   */
  private fun drawGrand(m: JSONObject) {
    val p = m.optJSONObject("palette") ?: return
    val bg = colorCss(p.optString("bg"), Color.rgb(13, 23, 48))
    val panel = colorCss(p.optString("panel"), Color.rgb(19, 31, 66))
    val ink = color(p.optString("text"))
    val accent = color(p.optString("accent"), Color.rgb(255, 201, 60))
    val team = m.optJSONObject("team")
    val teamColour = color(team?.optString("colour"), Color.RED)
    val oppColour = color(m.optString("opponentColour"), Color.RED)
    val title = optStr(m, "title") ?: ""
    val venue = optStr(m, "venue") ?: ""

    val stripH = 62f
    val playH = 82f
    val y0 = H - (stripH + 3f + playH)
    val w = W.toFloat()

    // Match strip.
    fill(bg)
    canvas.drawRect(0f, y0, w, y0 + stripH, paint)
    val scy = y0 + stripH / 2
    teamDisc(54f, scy, 20f, teamColour, team?.optString("short") ?: "", team?.optString("logo"))
    text(18f, heavy, ink)
    canvas.drawText(fit((team?.optString("name") ?: "").uppercase(), 300f), 86f, y0 + 28f, paint)
    val scoreText = m.optString("score").replace('-', '/')
    text(17f, heavy, accent)
    canvas.drawText(scoreText, 86f, y0 + 50f, paint)
    val sw = paint.measureText(scoreText)
    text(12.5f, heavy, Color.rgb(159, 176, 201))
    canvas.drawText("(${m.optString("overs").substringBefore(" / ")} ov)", 86f + sw + 8f, y0 + 50f, paint)
    if (title.isNotBlank()) {
      text(17f, heavy, ink, Paint.Align.CENTER)
      paint.letterSpacing = 0.22f
      canvas.drawText(fit(title.uppercase(), 440f), w / 2, y0 + 30f, paint)
    }
    if (venue.isNotBlank()) {
      text(12.5f, heavy, Color.rgb(143, 163, 196), Paint.Align.CENTER)
      paint.letterSpacing = 0.12f
      canvas.drawText(fit(venue.uppercase(), 440f), w / 2, y0 + 52f, paint)
    }
    val oppScore = optStr(m, "opponentScore")
    val oppState = if (oppScore != null) "$oppScore (${optStr(m, "opponentOvers") ?: ""})" else "YET TO BAT"
    teamDisc(w - 54f, scy, 20f, oppColour, m.optString("opponent"), m.optString("opponentLogo"))
    text(18f, heavy, ink, Paint.Align.RIGHT)
    canvas.drawText(fit((optStr(m, "opponentName") ?: "").uppercase(), 300f), w - 86f, y0 + 28f, paint)
    text(12.5f, heavy, if (oppScore != null) accent else Color.rgb(143, 163, 196), Paint.Align.RIGHT)
    canvas.drawText(oppState, w - 86f, y0 + 50f, paint)
    fill(Color.rgb(209, 15, 37))
    canvas.drawRect(0f, y0 + stripH, w, y0 + stripH + 3f, paint)

    // Play tier.
    val py = y0 + stripH + 3f
    fill(panel)
    canvas.drawRect(0f, py, w, py + playH, paint)
    val cy = py + playH / 2
    text(44f, heavy, ink)
    canvas.drawText(scoreText, 34f, cy + 16f, paint)
    val bigW = paint.measureText(scoreText)
    val metaX = 34f + bigW + 18f
    text(13f, heavy, Color.rgb(185, 199, 222))
    canvas.drawText("OVERS", metaX, cy - 4f, paint)
    text(15f, heavy, accent)
    canvas.drawText(m.optString("overs"), metaX, cy + 16f, paint)
    val metaW = paint.measureText(m.optString("overs"))
    var divX = metaX + metaW + 24f
    fill(Color.argb(36, 255, 255, 255))
    canvas.drawRect(divX, py + 14f, divX + 1.5f, py + playH - 14f, paint)

    // Batters.
    val batters = m.optJSONArray("batters")
    var nameW = 0f
    var runsW = 0f
    var ballsW = 0f
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      text(20f, heavy, Color.WHITE)
      nameW = max(nameW, paint.measureText(b.optString("name").uppercase()) + if (b.optBoolean("onStrike")) 14f else 0f)
      text(21f, heavy, Color.WHITE)
      runsW = max(runsW, paint.measureText(b.optInt("runs").toString()))
      text(15f, normal, Color.WHITE)
      ballsW = max(ballsW, paint.measureText("(${b.optInt("balls")})"))
    }
    val batsX = divX + 24f
    val batsRight = batsX + nameW + 10f + runsW + 8f + ballsW
    for (i in 0 until (batters?.length() ?: 0)) {
      val b = batters!!.getJSONObject(i)
      val y = cy - 8f + i * 30f
      val onStrike = b.optBoolean("onStrike")
      text(15f, normal, Color.rgb(147, 166, 196), Paint.Align.RIGHT)
      canvas.drawText("(${b.optInt("balls")})", batsRight, y, paint)
      text(21f, heavy, Color.WHITE, Paint.Align.RIGHT)
      canvas.drawText(b.optInt("runs").toString(), batsRight - ballsW - 8f, y, paint)
      text(20f, if (onStrike) heavy else normal, if (onStrike) Color.WHITE else Color.rgb(199, 210, 228))
      val nm = fit(b.optString("name").uppercase(), nameW)
      canvas.drawText(nm, batsX, y, paint)
      if (onStrike) {
        val nw = paint.measureText(nm)
        text(20f, heavy, accent)
        canvas.drawText("*", batsX + nw + 4f, y, paint)
      }
    }
    divX = batsRight + 24f
    fill(Color.argb(36, 255, 255, 255))
    canvas.drawRect(divX, py + 14f, divX + 1.5f, py + playH - 14f, paint)

    // Bowler.
    val bowler = m.optJSONObject("bowler")
    val bowlerName = (bowler?.optString("name") ?: optStr(m, "opponentName") ?: "").uppercase()
    val figures = bowler?.optString("figures") ?: ""
    val bowlX = divX + 24f
    text(11f, heavy, Color.rgb(126, 146, 180))
    paint.letterSpacing = 0.18f
    canvas.drawText("BOWLING", bowlX, py + 24f, paint)
    val dSlide = if (bowlerT >= 0f && bowlerT < 1f) (1f - bowlerT) * 26f else 0f
    bowlerPulse(bowlX - 6f + dSlide, py + 30f, 222f, 46f, accent)
    text(19f, heavy, Color.WHITE)
    canvas.drawText(fit(bowlerName, 210f), bowlX + dSlide, py + 48f, paint)
    if (figures.isNotEmpty()) {
      text(16f, heavy, accent)
      canvas.drawText(figures, bowlX, py + 70f, paint)
    }

    // This over + the rates, right-aligned.
    text(11f, heavy, Color.rgb(126, 146, 180), Paint.Align.RIGHT)
    paint.letterSpacing = 0.18f
    canvas.drawText("THIS OVER", w - 34f, py + 24f, paint)
    val chips = m.optJSONArray("chips")
    val n = chips?.length() ?: 0
    val shown = min(n, 6)
    var cx = w - 34f - (shown * 32f - 6f) + 13f
    val from = max(0, n - shown)
    for (i in from until n) {
      ballDisc(chips!!.getJSONObject(i), cx, py + 44f, 13f, i == n - 1, Color.rgb(34, 51, 92), p)
      cx += 32f
    }
    val crr = optStr(m, "crr")
    val pship = optStr(m, "partnership")
    val grandFacts = rotFacts(m, 2)
    if (grandFacts != null) {
      // The rotating pair, in the rates line's style: labels pale, values white.
      val parts = mutableListOf<Pair<String, Boolean>>()
      for (i in 0 until grandFacts.length()) {
        val f = grandFacts.getJSONObject(i)
        if (i > 0) parts.add("  ·  " to false)
        parts.add("${f.optString("label")} " to false)
        parts.add(f.optString("value") to true)
      }
      var total = 0f
      for ((t, bold) in parts) {
        text(14f, if (bold) heavy else normal, Color.WHITE)
        total += paint.measureText(t)
      }
      var rx = w - 34f - total
      for ((t, bold) in parts) {
        text(14f, if (bold) heavy else normal, if (bold) Color.WHITE else Color.rgb(185, 199, 222))
        canvas.drawText(t, rx, py + 72f, paint)
        rx += paint.measureText(t)
      }
    } else if (crr != null || pship != null) {
      // "CRR 8.00 · P'SHIP 56 (34)": labels pale, values white, right-aligned as one line.
      val parts = mutableListOf<Pair<String, Boolean>>()
      if (crr != null) {
        parts.add("CRR " to false)
        parts.add(crr to true)
      }
      if (crr != null && pship != null) parts.add("  ·  " to false)
      if (pship != null) {
        parts.add("P'SHIP " to false)
        parts.add(pship to true)
      }
      var total = 0f
      for ((t, bold) in parts) {
        text(14f, if (bold) heavy else normal, Color.WHITE)
        total += paint.measureText(t)
      }
      var rx = w - 34f - total
      for ((t, bold) in parts) {
        text(14f, if (bold) heavy else normal, if (bold) Color.WHITE else Color.rgb(185, 199, 222))
        canvas.drawText(t, rx, py + 72f, paint)
        rx += paint.measureText(t)
      }
    } else {
      val strip = m.optJSONArray("strip")
      if ((strip?.length() ?: 0) > 0) {
        text(14f, heavy, Color.rgb(185, 199, 222), Paint.Align.RIGHT)
        canvas.drawText(fit(strip!!.getJSONObject(0).optString("text").uppercase(), 340f), w - 34f, py + 72f, paint)
      }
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
    val stripH = if (stripCount > 0 || (m.optJSONArray("facts")?.length() ?: 0) > 0) 30f else 0f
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
    val tSlide = if (bowlerT >= 0f && bowlerT < 1f) (1f - bowlerT) * 26f else 0f
    bowlerPulse(bx - 6f + tSlide, ly + 8f, w - batW - 12f, 58f, accent)
    text(17f, heavy, ink)
    val bowlerName = (if (bowler != null) bowler.optString("name") else m.optString("opponent")).uppercase()
    canvas.drawText(fit(bowlerName, w - batW - 24f), bx + tSlide, ly + 30f, paint)
    if (bowler != null) {
      text(19f, heavy, accent)
      canvas.drawText(bowler.optString("figures"), bx + tSlide, ly + 58f, paint)
    }

    fill(teamColour)
    canvas.drawRect(x0, y0, x0 + w, y0 + 4f, paint)
    canvas.restore()

    val tallFacts = factsAsStrip(m, 3)
    drawStrip(tallFacts ?: strip, tallFacts?.length() ?: stripCount, x0, y0 + barH + 6f, stripH - 6f, w, bg, panel, ink, accent)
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
    val stripH = if (stripCount > 0 || (m.optJSONArray("facts")?.length() ?: 0) > 0) 30f else 0f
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
    val wSlide = if (bowlerT >= 0f && bowlerT < 1f) (1f - bowlerT) * 26f else 0f
    bowlerPulse(bx - 6f + wSlide, y0 + 8f, bowlerW - 24f, 30f, accent)
    text(19f, heavy, accent)
    val figW = if (figures.isNotEmpty()) paint.measureText(figures) + 10f else 0f
    text(19f, heavy, ink)
    val shown = fit(bowlerName, bowlerW - 36f - figW)
    canvas.drawText(shown, bx + wSlide, y0 + 30f, paint)
    if (figures.isNotEmpty()) {
      val nameW = paint.measureText(shown)
      text(19f, heavy, accent)
      canvas.drawText(figures, bx + wSlide + nameW + 10f, y0 + 30f, paint)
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

    val wideFacts = factsAsStrip(m, 3)
    drawStrip(wideFacts ?: strip, wideFacts?.length() ?: stripCount, x0, y0 + barH + 6f, stripH - 6f, w, bg, panel, ink, accent)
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
