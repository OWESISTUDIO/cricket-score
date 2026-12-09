/**
 * Logo background removal (FAISAL, 2026-12-09: "Koi bhi bg ho nikal de app" —
 * whatever the background colour, the app removes it).
 *
 * The algorithm, in three steps, each testable on raw pixels with no image
 * decoder involved:
 *
 * 1. Detect: sample the border pixels, bucket them by colour, and take the
 *    most common bucket as the background. When no one colour owns the border
 *    (a photo-like or multi-colour background) there is no confident answer
 *    and the image is left untouched — that is the honest limit of this
 *    feature, not a failure to try.
 * 2. Flood-fill: from every border pixel, walk inward through pixels close
 *    to the background colour and clear them. Only edge-connected background
 *    goes — a white patch INSIDE the logo (a ball, a letter) survives, which
 *    a global chroma-key would have eaten.
 * 3. Feather: a kept pixel next to a cleared one, and close to the background
 *    colour, goes semi-transparent, so the edge does not come out as a hard
 *    white fringe.
 *
 * The numbers below (tolerance 36, feather to 1.5×, the 45% border share,
 * the 512px working cap) are the ONE place they live: the web canvas cleaner
 * (logoBgClean.ts) and the native Kotlin cleaner (LogoBg.kt in the
 * live-studio module) carry the same values, so a logo cleaned on either
 * side comes out the same.
 */

/** A colour distance that reads the way eyes do: green counts most, blue least. */
export function colourDistance(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
}

/** Two pixels count as the same background colour within this distance. */
export const BG_TOLERANCE = 36;
/** The feather band reaches this far past the tolerance. */
export const BG_FEATHER = 1.5;
/** The border share the winning colour needs before it counts as the background. */
export const BG_MIN_BORDER_SHARE = 0.45;
/** The longest side the cleaners work at — a logo never needs more. */
export const BG_MAX_SIDE = 512;

type Rgb = [number, number, number];

/**
 * The background colour of an image, from its border: the average of the
 * most common colour bucket among the border pixels. Null when no one colour
 * owns the border (a photo-like background) — the caller leaves the image
 * alone. `data` is RGBA, row-major, `width` × `height`.
 */
export function detectBackgroundColor(data: Uint8ClampedArray | readonly number[], width: number, height: number): Rgb | null {
  if (width < 3 || height < 3 || data.length < width * height * 4) return null;
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  let sampled = 0;
  const take = (i: number) => {
    const a = data[i + 3] ?? 0;
    if (a < 128) return; // A transparent border pixel is no background at all.
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    // 4 bits a channel: near-identical shades land in one bucket, distinct
    // colours (a photo's sky, a crowd) scatter across many.
    const key = `${String(r >> 4)}.${String(g >> 4)}.${String(b >> 4)}`;
    const slot = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    slot.count += 1;
    slot.r += r;
    slot.g += g;
    slot.b += b;
    buckets.set(key, slot);
    sampled += 1;
  };
  // Every border pixel: the top and bottom rows, the left and right columns.
  for (let x = 0; x < width; x++) {
    take((0 * width + x) * 4);
    take(((height - 1) * width + x) * 4);
  }
  for (let y = 1; y < height - 1; y++) {
    take((y * width + 0) * 4);
    take((y * width + (width - 1)) * 4);
  }
  if (sampled === 0) return null;
  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const slot of buckets.values()) {
    if (!best || slot.count > best.count) best = slot;
  }
  if (!best || best.count / sampled < BG_MIN_BORDER_SHARE) return null;
  return [Math.round(best.r / best.count), Math.round(best.g / best.count), Math.round(best.b / best.count)];
}

/**
 * The image with its edge-connected background cleared: a new RGBA array the
 * same size, background pixels at alpha 0, the logo itself untouched, and a
 * one-pixel feather where the two meet. Pass the colour from
 * `detectBackgroundColor`; with no background, hand the data back unchanged.
 */
export function removeBackground(
  data: Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
  bg: Rgb,
  tolerance: number = BG_TOLERANCE,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  if (width < 3 || height < 3) return out;
  const removed = new Uint8Array(width * height);
  const stack: number[] = [];
  const isBg = (i: number): boolean => {
    const a = data[i + 3] ?? 0;
    if (a < 128) return true; // Already transparent: background, and the flood passes through.
    return colourDistance([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0], bg) <= tolerance;
  };
  const push = (x: number, y: number) => {
    const at = y * width + x;
    if (removed[at]) return;
    if (!isBg(at * 4)) return;
    removed[at] = 1;
    stack.push(at);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const at = stack.pop() as number;
    const x = at % width;
    const y = Math.floor(at / width);
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }
  const featherLimit = tolerance * BG_FEATHER;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const i = at * 4;
      if (removed[at]) {
        out[i + 3] = 0;
        continue;
      }
      // A kept pixel touching cleared background, and close to the background
      // colour, is an anti-aliased edge — soften it instead of leaving a fringe.
      const touches =
        (x > 0 && removed[at - 1]) ||
        (x < width - 1 && removed[at + 1]) ||
        (y > 0 && removed[at - width]) ||
        (y < height - 1 && removed[at + width]);
      if (touches) {
        const d = colourDistance([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0], bg);
        if (d <= featherLimit) out[i + 3] = Math.min(out[i + 3] ?? 255, 140);
      }
    }
  }
  return out;
}

/** A cleaned logo file is named so: the migration skips it on the next launch. */
export const isCleanedLogoUri = (uri: string): boolean => uri.includes('-clean.');

/** A gallery logo worth cleaning: a local file, not a built-in marker, not already cleaned. */
export function needsLogoCleaning(uri: string | undefined | null): uri is string {
  if (!uri) return false;
  if (uri.startsWith('default:')) return false;
  if (isCleanedLogoUri(uri)) return false;
  return uri.startsWith('file://') || uri.startsWith('content://');
}
