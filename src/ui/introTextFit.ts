/*
 * Font-size math for the launch intro's three texts (CRICKET / with Moosa / LIVE).
 *
 * Why this exists: on FAISAL's phone (360 dp wide) all three texts truncated —
 * "CRICKE" + half a T, "with Mo…", "LI…" — even though the layout gives them
 * far more room than the strings need. Measured with the real Poppins TTFs:
 *   "CRICKET"  Poppins_800ExtraBold 43.2 dp = 206.7 dp wide, row is 336 dp
 *   "with Moosa" Poppins_700Bold 24 dp   = 141.2 dp wide, container is 360 dp
 *   "LIVE"     Poppins_800ExtraBold 15 dp = 34.4 dp wide, 59 dp available
 * So the shortfall is in the on-device single-line measurement, not the intended
 * layout — and a `numberOfLines={1}` Text with no shrink-to-fit turns any such
 * shortfall into a visible truncation. The texts now also use
 * `adjustsFontSizeToFit`, so they shrink instead of clipping; these helpers
 * make the *base* sizes provably safe too, with a margin on narrow screens.
 *
 * The advance figures below are the glyph advances (no letter spacing) measured
 * from the bundled @expo-google-fonts/poppins TTFs; width(fs) =
 * advancePerEm * fs + letterSpacing * length (spacing after every glyph, the
 * conservative Android reading).
 */

/** Glyph advances, in em, measured from the real Poppins TTFs. */
export const TITLE_ADVANCE_PER_EM = 4.368; // "CRICKET", Poppins_800ExtraBold
export const SUB_ADVANCE_PER_EM = 5.883; // "with Moosa", Poppins_700Bold
export const LIVE_ADVANCE_PER_EM = 2.093; // "LIVE", Poppins_800ExtraBold

const MIN_FONT_SIZE = 8;

/** Width in dp of a string at a font size, from its measured advance. */
export function fittedTextWidth(advancePerEm: number, letterSpacing: number, length: number, fontSize: number): number {
  return advancePerEm * fontSize + letterSpacing * length;
}

/**
 * Largest font size at which the string still fits `maxWidth`, never above
 * `baseSize` and never below the floor. At ordinary widths this returns
 * `baseSize` untouched — it only bites on absurdly narrow screens.
 */
export function fitFontSize(advancePerEm: number, letterSpacing: number, length: number, maxWidth: number, baseSize: number): number {
  const fit = (maxWidth - letterSpacing * length) / advancePerEm;
  return Math.max(MIN_FONT_SIZE, Math.min(baseSize, fit));
}

/** Title size: base min(50, W * 0.12), capped so CRICKET keeps 8 dp clear each side of its row. */
export function introTitleFontSize(width: number): number {
  const base = Math.min(50, width * 0.12);
  return fitFontSize(TITLE_ADVANCE_PER_EM, 3, 7, width - 24 - 16, base);
}

/** Subtitle size: base 24, capped so "with Moosa" keeps 16 dp clear each side. */
export function introSubFontSize(width: number): number {
  return fitFontSize(SUB_ADVANCE_PER_EM, 0, 10, width - 32, 24);
}

/** LIVE size: base 15, capped to the width left inside the pill after dot, gap and padding. */
export function introLiveFontSize(availableWidth: number): number {
  return fitFontSize(LIVE_ADVANCE_PER_EM, 1, 4, availableWidth, 15);
}
