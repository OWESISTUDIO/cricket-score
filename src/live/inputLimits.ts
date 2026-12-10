/** Resource/shape guards for untrusted public publications; these do not authenticate owners. */
export const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length <= max;
export const isCode = (v: unknown): v is string => typeof v === 'string' && /^[A-Z0-9]{6}$/.test(v);
export const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
export const isStamp = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= Date.now() + 120_000;
export const isTextList = (v: unknown, count: number, length = 500): v is string[] =>
  Array.isArray(v) && v.length <= count && v.every((s) => isText(s, length));
export const fitsPayload = (payload: string, bytes: number): boolean =>
  payload.length <= bytes && new TextEncoder().encode(payload).byteLength <= bytes;

/** Cap storage, not just the rendered slice. Reject duplicate/older copies from a second broker. */
export function keepNewest<T extends { updatedAt: number }>(items: Map<string, T>, code: string, item: T, limit: number): boolean {
  const old = items.get(code);
  if (old && old.updatedAt >= item.updatedAt) return false;
  if (!old && items.size >= limit) {
    let oldestKey = '';
    let oldestTime = Infinity;
    for (const [key, value] of items) {
      if (value.updatedAt < oldestTime) { oldestKey = key; oldestTime = value.updatedAt; }
    }
    if (item.updatedAt <= oldestTime) return false;
    items.delete(oldestKey);
  }
  items.set(code, item);
  return true;
}
