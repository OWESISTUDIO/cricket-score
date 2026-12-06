import { META } from './config';
import { AccountError } from './errors';
import type { LiveSession } from './youtubeApi';

/** Somewhere to go live: the person's own profile or a Page they manage (with its own token). */
export interface FbTarget {
  id: string;
  name: string;
  kind: 'profile' | 'page';
  token: string;
  /** A profile live is limited by Meta (60 days old, 100 followers); Pages are the reliable route. */
  limited?: boolean;
  /** When this token stops working, in ms since the epoch. Absent = unknown (old saves), never expired. */
  expiresAt?: number;
}

/** True when a saved token is known to be past its expiry. No expiry stored means unknown, not expired. */
export function isFbTargetExpired(t: FbTarget): boolean {
  return typeof t.expiresAt === 'number' && Date.now() >= t.expiresAt;
}

export interface FacebookTargetsResult {
  /** Pages first, the profile last (and marked limited). */
  targets: FbTarget[];
  /** Set when the Pages list could not be loaded: only the profile is listed, not silently. */
  pagesError: AccountError | null;
}

type Fetch = typeof fetch;

function facebookError(body: unknown, status: number): AccountError {
  const e = (body as { error?: { code?: number; message?: string } } | null)?.error;
  const code = e?.code ?? 0;
  const msg = e?.message ?? '';
  if (code === 190 || code === 102) return new AccountError('expired', msg);
  if (code === 368 || /eligib|not allowed to go live|followers/i.test(msg)) return new AccountError('not-enabled', msg);
  if (code === 10 || (code >= 200 && code < 300)) return new AccountError('denied', msg);
  return new AccountError('other', msg || String(status));
}

async function graph<T>(f: Fetch, method: 'GET' | 'POST' | 'DELETE', path: string, params: Record<string, string>): Promise<T> {
  const q = new URLSearchParams(params).toString();
  const r =
    method === 'GET'
      ? await f(`${META.graph}${path}?${q}`)
      : method === 'DELETE'
        ? await f(`${META.graph}${path}?${q}`, { method: 'DELETE' })
        : await f(`${META.graph}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: q });
  const json: unknown = await r.json().catch(() => null);
  if (!r.ok || (json as { error?: unknown } | null)?.error) throw facebookError(json, r.status);
  return json as T;
}

/**
 * Pages first, then the profile last (marked limited — Meta restricts profile live). The Pages
 * list failing is reported in `pagesError` instead of silently leaving only the profile.
 * `userExpiresAt` is the user token's expiry from the login response, when Facebook gave one.
 */
export async function facebookTargets(userToken: string, f: Fetch = fetch, userExpiresAt?: number): Promise<FacebookTargetsResult> {
  const me = await graph<{ id: string; name: string }>(f, 'GET', '/me', { fields: 'id,name', access_token: userToken });
  let pagesError: AccountError | null = null;
  const pages = await graph<{ data?: { id: string; name: string; access_token?: string }[] }>(f, 'GET', '/me/accounts', {
    fields: 'id,name,access_token',
    limit: '100',
    access_token: userToken,
  }).catch((e: unknown) => {
    pagesError = new AccountError('pages', e instanceof Error ? e.message : String(e));
    return { data: [] as { id: string; name: string; access_token?: string }[] };
  });
  const list: FbTarget[] = [];
  for (const p of pages.data ?? []) if (p.access_token) list.push({ id: p.id, name: p.name, kind: 'page', token: p.access_token });
  list.push({ id: me.id, name: me.name, kind: 'profile', token: userToken, limited: true, ...(userExpiresAt ? { expiresAt: userExpiresAt } : {}) });
  return { targets: list, pagesError };
}

/**
 * Where people watch. A live video's own id is not a page anyone can open: Facebook gives the
 * real address as permalink_url (a path like /page/videos/123/), or failing that the video's id.
 */
async function facebookWatchUrl(f: Fetch, liveId: string, target: FbTarget): Promise<string> {
  try {
    const info = await graph<{ permalink_url?: string; video?: { id?: string } }>(f, 'GET', `/${liveId}`, { fields: 'permalink_url,video', access_token: target.token });
    const link = info.permalink_url ?? '';
    if (link) return link.startsWith('http') ? link : `https://www.facebook.com${link.startsWith('/') ? '' : '/'}${link}`;
    if (info.video?.id) return `https://www.facebook.com/watch/?v=${info.video.id}`;
  } catch {
    // Fall through to the page or profile itself, where the live shows at the top.
  }
  return `https://www.facebook.com/watch/?v=${encodeURIComponent(liveId)}`;
}

export async function checkFacebookResume(id: string, target: FbTarget, f: Fetch = fetch): Promise<void> {
  if (isFbTargetExpired(target)) throw new AccountError('expired');
  const result = await graph<{ status?: string }>(f, 'GET', `/${encodeURIComponent(id)}`, {
    fields: 'status',
    access_token: target.token,
  });
  if (!result.status || ['LIVE_STOPPED', 'PROCESSING', 'VOD', 'LIVE_DELETED'].includes(result.status)) {
    throw new AccountError('broadcast-ended');
  }
}

/** Deletes a live video, e.g. one created moments ago whose stream address never arrived. */
export async function deleteFacebookLive(id: string, target: FbTarget, f: Fetch = fetch): Promise<void> {
  await graph(f, 'DELETE', `/${encodeURIComponent(id)}`, { access_token: target.token });
}

/** Starts a live video on the chosen profile or Page and returns its RTMPS address. */
export async function startFacebook(target: FbTarget, title: string, f: Fetch = fetch, privacy: 'EVERYONE' | 'ALL_FRIENDS' | 'SELF' = 'EVERYONE'): Promise<LiveSession> {
  if (isFbTargetExpired(target)) throw new AccountError('expired');
  const params: Record<string, string> = {
    status: 'LIVE_NOW',
    title: title.trim().slice(0, 250) || 'Cricket live',
    description: title.trim() || 'Cricket live',
    access_token: target.token,
  };
  if (target.kind === 'profile') params.privacy = JSON.stringify({ value: privacy });
  const live = await graph<{ id: string; secure_stream_url?: string; stream_url?: string }>(f, 'POST', `/${target.id}/live_videos`, params);
  const url = live.secure_stream_url ?? live.stream_url ?? '';
  if (!url) {
    // A live video was made but has nowhere to send video: remove it rather than leaving an
    // empty live on the profile/Page. A failed delete must not hide the real failure.
    await deleteFacebookLive(live.id, target, f).catch(() => undefined);
    throw new AccountError('other', 'no stream url');
  }
  return {
    platform: 'facebook',
    id: live.id,
    targetId: target.id,
    url,
    watchUrl: await facebookWatchUrl(f, live.id, target),
    end: async () => {
      await graph(f, 'POST', `/${live.id}`, { end_live_video: 'true', access_token: target.token }).catch(() => undefined);
    },
  };
}

/** Re-wraps a saved Facebook live video so a paused/dropped live can resume on the same link. */
export function resumeFacebook(id: string, url: string, watchUrl: string, target: FbTarget, f: Fetch = fetch): LiveSession {
  return {
    platform: 'facebook',
    id,
    targetId: target.id,
    url,
    watchUrl,
    end: async () => {
      await graph(f, 'POST', `/${id}`, { end_live_video: 'true', access_token: target.token }).catch(() => undefined);
    },
  };
}
