import { AccountError } from './errors';

/** A live started through an account: where to send the video, and how to finish it there. */
export interface LiveSession {
  platform?: 'youtube' | 'facebook';
  id?: string;
  targetId?: string;
  url: string;
  watchUrl: string;
  end: () => Promise<void>;
}

export type Privacy = 'public' | 'unlisted';
type Fetch = typeof fetch;
const YT = 'https://www.googleapis.com/youtube/v3';

function youTubeError(status: number, body: unknown): AccountError {
  const err = (body as { error?: { errors?: { reason?: string }[]; message?: string } } | null)?.error;
  const reason = err?.errors?.[0]?.reason ?? '';
  if (status === 401) return new AccountError('expired', reason);
  if (/liveStreamingNotEnabled|livePermissionBlocked|insufficientLivePermissions|liveBroadcastNotEnabled/i.test(reason)) return new AccountError('not-enabled', reason);
  if (status === 403) return new AccountError('denied', reason || (err?.message ?? ''));
  return new AccountError('other', reason || String(status));
}

async function call<T>(f: Fetch, token: string, method: string, path: string, body?: unknown): Promise<T> {
  const r = await f(`${YT}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json: unknown = await r.json().catch(() => null);
  if (!r.ok) throw youTubeError(r.status, json);
  return json as T;
}

/** Deletes a broadcast left behind when a later step of starting it failed. */
export async function deleteYouTubeBroadcast(id: string, token: string, f: Fetch = fetch): Promise<void> {
  await call(f, token, 'DELETE', `/liveBroadcasts?id=${encodeURIComponent(id)}`);
}

/** Deletes a stream left behind when binding it to its broadcast failed. */
export async function deleteYouTubeStream(id: string, token: string, f: Fetch = fetch): Promise<void> {
  await call(f, token, 'DELETE', `/liveStreams?id=${encodeURIComponent(id)}`);
}

type CreatedStream = { id: string; cdn: { ingestionInfo: { ingestionAddress: string; streamName: string } } };

/**
 * Makes a broadcast on the signed-in channel, a stream for it, binds the two and returns the
 * RTMP address. The broadcast starts when video arrives and is ended explicitly. If making the
 * stream or binding fails, what was already made is deleted (best effort, stream first) so a
 * retry does not leave empty broadcasts on the channel; the original failure is still thrown.
 */
export async function startYouTube(token: string, opts: { title: string; privacy: Privacy }, f: Fetch = fetch): Promise<LiveSession> {
  const title = opts.title.trim().slice(0, 100) || 'Cricket live';
  const broadcast = await call<{ id: string }>(f, token, 'POST', '/liveBroadcasts?part=snippet,status,contentDetails', {
    snippet: { title, scheduledStartTime: new Date().toISOString() },
    status: { privacyStatus: opts.privacy, selfDeclaredMadeForKids: false },
    contentDetails: { enableAutoStart: true, enableAutoStop: false, latencyPreference: 'low', monitorStream: { enableMonitorStream: false } },
  });
  let stream: CreatedStream | undefined;
  try {
    stream = await call<CreatedStream>(
      f,
      token,
      'POST',
      '/liveStreams?part=snippet,cdn,contentDetails',
      { snippet: { title }, cdn: { ingestionType: 'rtmp', resolution: 'variable', frameRate: 'variable' }, contentDetails: { isReusable: false } },
    );
    await call(f, token, 'POST', `/liveBroadcasts/bind?id=${encodeURIComponent(broadcast.id)}&part=id,contentDetails&streamId=${encodeURIComponent(stream.id)}`);
  } catch (e) {
    if (stream) await deleteYouTubeStream(stream.id, token, f).catch(() => undefined);
    await deleteYouTubeBroadcast(broadcast.id, token, f).catch(() => undefined);
    throw e;
  }
  const info = stream.cdn.ingestionInfo;
  const url = `${info.ingestionAddress.replace(/\/$/, '')}/${info.streamName}`;
  const watchUrl = `https://youtu.be/${broadcast.id}`;
  return {
    platform: 'youtube',
    id: broadcast.id,
    url,
    watchUrl,
    end: async () => {
      // Auto-stop is off (so a dropped connection can come back to the same live); 'Band' ends it.
      await call(f, token, 'POST', `/liveBroadcasts/transition?broadcastStatus=complete&id=${encodeURIComponent(broadcast.id)}&part=status`).catch(() => undefined);
    },
  };
}

export async function checkYouTubeResume(id: string, token: string, f: Fetch = fetch): Promise<void> {
  const result = await call<{ items?: { status?: { lifeCycleStatus?: string } }[] }>(
    f, token, 'GET', `/liveBroadcasts?part=status&id=${encodeURIComponent(id)}`,
  );
  const status = result.items?.[0]?.status?.lifeCycleStatus;
  if (!status || status === 'complete' || status === 'revoked') {
    throw new AccountError('broadcast-ended');
  }
}

/** Re-wraps a saved YouTube broadcast so a paused/dropped live can resume on the exact same link. */
export function resumeYouTube(id: string, url: string, watchUrl: string, getToken: () => Promise<string>, f: Fetch = fetch): LiveSession {
  return {
    platform: 'youtube',
    id,
    url,
    watchUrl,
    end: async () => {
      const token = await getToken();
      await call(f, token, 'POST', `/liveBroadcasts/transition?broadcastStatus=complete&id=${encodeURIComponent(id)}&part=status`).catch(() => undefined);
    },
  };
}
