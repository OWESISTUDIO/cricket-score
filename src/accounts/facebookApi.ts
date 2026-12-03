import { META } from './config';
import { AccountError } from './errors';
import type { LiveSession } from './youtubeApi';

/** Somewhere to go live: the person's own profile or a Page they manage (with its own token). */
export interface FbTarget {
  id: string;
  name: string;
  kind: 'profile' | 'page';
  token: string;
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

async function graph<T>(f: Fetch, method: 'GET' | 'POST', path: string, params: Record<string, string>): Promise<T> {
  const q = new URLSearchParams(params).toString();
  const r =
    method === 'GET'
      ? await f(`${META.graph}${path}?${q}`)
      : await f(`${META.graph}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: q });
  const json: unknown = await r.json().catch(() => null);
  if (!r.ok || (json as { error?: unknown } | null)?.error) throw facebookError(json, r.status);
  return json as T;
}

/** The person's profile first, then every Page they manage. */
export async function facebookTargets(userToken: string, f: Fetch = fetch): Promise<FbTarget[]> {
  const me = await graph<{ id: string; name: string }>(f, 'GET', '/me', { fields: 'id,name', access_token: userToken });
  const pages = await graph<{ data?: Array<{ id: string; name: string; access_token?: string }> }>(f, 'GET', '/me/accounts', {
    fields: 'id,name,access_token',
    limit: '100',
    access_token: userToken,
  }).catch(() => ({ data: [] }));
  const list: FbTarget[] = [{ id: me.id, name: me.name, kind: 'profile', token: userToken }];
  for (const p of pages.data ?? []) if (p.access_token) list.push({ id: p.id, name: p.name, kind: 'page', token: p.access_token });
  return list;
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
  const result = await graph<{ status?: string }>(f, 'GET', `/${encodeURIComponent(id)}`, {
    fields: 'status',
    access_token: target.token,
  });
  if (!result.status || ['LIVE_STOPPED', 'PROCESSING', 'VOD', 'LIVE_DELETED'].includes(result.status)) {
    throw new AccountError('broadcast-ended');
  }
}

/** Starts a live video on the chosen profile or Page and returns its RTMPS address. */
export async function startFacebook(target: FbTarget, title: string, f: Fetch = fetch, privacy: 'EVERYONE' | 'ALL_FRIENDS' | 'SELF' = 'EVERYONE'): Promise<LiveSession> {
  const params: Record<string, string> = {
    status: 'LIVE_NOW',
    title: title.trim().slice(0, 250) || 'Cricket live',
    description: title.trim() || 'Cricket live',
    access_token: target.token,
  };
  if (target.kind === 'profile') params.privacy = JSON.stringify({ value: privacy });
  const live = await graph<{ id: string; secure_stream_url?: string; stream_url?: string }>(f, 'POST', `/${target.id}/live_videos`, params);
  const url = live.secure_stream_url ?? live.stream_url ?? '';
  if (!url) throw new AccountError('other', 'no stream url');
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
