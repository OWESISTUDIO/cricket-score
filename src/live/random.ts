/**
 * Randomness for ids and live codes (#27).
 *
 * `Math.random` is predictable enough to guess on an old WebView, so ids and codes now
 * come from real randomness where the platform has it, in this order:
 *  1. `expo-crypto` `getRandomBytes` — the native module on a phone (loaded lazily with
 *     `require`, because a static import breaks plain-Node runs: the Expo package needs
 *     the native runtime, so tests and the web bundler cannot load it at import time).
 *  2. `globalThis.crypto.getRandomValues` — web, Node, and newer Hermes.
 *  3. Last resort only: `Math.random` mixed with `Date.now()` and a per-process counter
 *     that moves on every call, so two ids made in the same millisecond cannot collide.
 *
 * Nothing here changes the shape of what callers already produce, and no id or code
 * already saved anywhere is ever rewritten — this only affects newly generated ones.
 */

const BASE36 = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Moves on every fallback call, so a frozen clock + fixed Math.random still gives new ids. */
let counter = 0;

type ExpoCryptoModule = { getRandomBytes?: (n: number) => Uint8Array };
// `require` is how Metro/RN loads a module synchronously; other runtimes may not have it.
declare const require: ((id: string) => unknown) | undefined;

/** The expo-crypto module once resolved, null when it cannot be loaded here. */
let expoCrypto: ExpoCryptoModule | null | undefined;

function expoRandomBytes(byteCount: number): Uint8Array | null {
  if (expoCrypto === undefined) {
    try {
      const mod = (typeof require === 'function' ? require('expo-crypto') : null) as ExpoCryptoModule | null;
      expoCrypto = mod && typeof mod.getRandomBytes === 'function' ? mod : null;
    } catch {
      // Not bundled, or no native module in this runtime (web, tests): fall through.
      expoCrypto = null;
    }
  }
  if (!expoCrypto?.getRandomBytes) return null;
  try {
    const bytes = expoCrypto.getRandomBytes(byteCount);
    return bytes && bytes.length === byteCount ? bytes : null;
  } catch {
    return null;
  }
}

function webCryptoBytes(byteCount: number): Uint8Array | null {
  try {
    const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
    if (c?.getRandomValues) {
      const bytes = c.getRandomValues(new Uint8Array(byteCount));
      return bytes.length === byteCount ? bytes : null;
    }
  } catch {
    // No Web Crypto in this runtime: fall through to the last resort.
  }
  return null;
}

/** Last resort only: an LCG seeded from the clock, Math.random and the call counter. */
function fallbackBytes(byteCount: number): Uint8Array {
  const out = new Uint8Array(byteCount);
  let seed =
    (Date.now() ^ Math.imul(counter++ + 1, 0x9e3779b1) ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
  for (let i = 0; i < byteCount; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223 + Math.floor(Math.random() * 0x100000000)) >>> 0;
    out[i] = (seed >>> 24) & 0xff;
  }
  return out;
}

/** `byteCount` random bytes from the strongest source this runtime has. */
export function randomBytes(byteCount: number): Uint8Array {
  return expoRandomBytes(byteCount) ?? webCryptoBytes(byteCount) ?? fallbackBytes(byteCount);
}

/** A uniform-ish integer in [0, max) — same `% max` behaviour as before, stronger source. */
export function randomInt(max: number): number {
  const bytes = randomBytes(4);
  const value = ((((bytes[0] ?? 0) << 24) | ((bytes[1] ?? 0) << 16) | ((bytes[2] ?? 0) << 8) | (bytes[3] ?? 0)) >>> 0);
  return value % max;
}

/** `length` characters from [0-9a-z], from random bytes rather than Math.random. */
export function randomBase36(length: number): string {
  const bytes = randomBytes(length);
  let out = '';
  for (const b of bytes) out += BASE36[(b ?? 0) % 36];
  return out;
}

/**
 * Same shape as the old timestamp ids: `<base36 timestamp><5 base36 chars>`.
 * Used for match, tournament, team, fixture and player ids.
 */
export function newUid(): string {
  return `${Date.now().toString(36)}${randomBase36(5)}`;
}

/** Same shape as before: `<prefix>-<8 base36 chars>` (e.g. `cwm-d-a1b2c3d4`). */
export function randomId(prefix: string): string {
  return `${prefix}-${randomBase36(8)}`;
}
