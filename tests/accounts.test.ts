import { describe, expect, it } from 'vitest';
import { AccountError, accountText } from '../src/accounts/errors';
import { checkFacebookResume, facebookTargets, resumeFacebook, startFacebook, type FbTarget } from '../src/accounts/facebookApi';
import { checkYouTubeResume, resumeYouTube, startYouTube } from '../src/accounts/youtubeApi';

interface Call {
  url: string;
  method: string;
  body?: string;
  auth?: string;
}

/** A fake fetch that answers each request from a list of [url part, status, json] in turn. */
function fakeFetch(answers: Array<[string, number, unknown]>) {
  const calls: Call[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? init.body : undefined, auth: headers.Authorization });
    const next = answers.shift();
    if (!next || !url.includes(next[0])) throw new Error(`unexpected ${url}`);
    return new Response(JSON.stringify(next[2]), { status: next[1] });
  }) as typeof fetch;
  return { f, calls };
}

describe('YouTube live through the account', () => {
  it('creates, binds and returns the ingest address', async () => {
    const { f, calls } = fakeFetch([
      ['/liveBroadcasts?', 200, { id: 'B1' }],
      ['/liveStreams?', 200, { id: 'S1', cdn: { ingestionInfo: { ingestionAddress: 'rtmp://a.rtmp.youtube.com/live2/', streamName: 'abcd-1234' } } }],
      ['/liveBroadcasts/bind?', 200, { id: 'B1' }],
      ['/liveBroadcasts/transition?', 200, {}],
    ]);
    const s = await startYouTube('tok', { title: 'Lions vs Tigers', privacy: 'unlisted' }, f);
    expect(s.url).toBe('rtmp://a.rtmp.youtube.com/live2/abcd-1234');
    expect(s.watchUrl).toBe('https://youtu.be/B1');
    expect(calls.every((c) => c.auth === 'Bearer tok' && c.method === 'POST')).toBe(true);
    const made = JSON.parse(calls[0].body ?? '{}') as { snippet: { title: string }; status: { privacyStatus: string }; contentDetails: { enableAutoStart: boolean; enableAutoStop: boolean } };
    expect(made.snippet.title).toBe('Lions vs Tigers');
    expect(made.status.privacyStatus).toBe('unlisted');
    // Starts by itself; does not end by itself, so a dropped stream can come back to it.
    expect(made.contentDetails.enableAutoStart).toBe(true);
    expect(made.contentDetails.enableAutoStop).toBe(false);
    expect(calls[2].url).toContain('id=B1');
    expect(calls[2].url).toContain('streamId=S1');
    await s.end();
    expect(calls[3].url).toContain('broadcastStatus=complete');
  });

  it('says plainly when the channel cannot go live yet', async () => {
    const { f } = fakeFetch([['/liveBroadcasts?', 403, { error: { errors: [{ reason: 'liveStreamingNotEnabled' }] } }]]);
    const e = await startYouTube('tok', { title: 'x', privacy: 'public' }, f).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(AccountError);
    expect((e as AccountError).reason).toBe('not-enabled');
    expect(accountText('YouTube', e)).toContain('YouTube Studio');
  });

  it('treats 401 as an old login', async () => {
    const { f } = fakeFetch([['/liveBroadcasts?', 401, { error: { errors: [{ reason: 'authError' }] } }]]);
    const e = (await startYouTube('tok', { title: 'x', privacy: 'public' }, f).catch((x: unknown) => x)) as AccountError;
    expect(e.reason).toBe('expired');
  });
});

describe('Facebook live through the account', () => {
  it('lists the profile first, then Pages with their own tokens', async () => {
    const { f, calls } = fakeFetch([
      ['/me?', 200, { id: 'U1', name: 'Moosa' }],
      ['/me/accounts?', 200, { data: [{ id: 'P1', name: 'Club Page', access_token: 'ptok' }, { id: 'P2', name: 'No token' }] }],
    ]);
    const list = await facebookTargets('utok', f);
    expect(list).toEqual([
      { id: 'U1', name: 'Moosa', kind: 'profile', token: 'utok' },
      { id: 'P1', name: 'Club Page', kind: 'page', token: 'ptok' },
    ]);
    expect(calls[0].url).toContain('access_token=utok');
  });

  it('starts on a Page with the Page token and ends it', async () => {
    const page: FbTarget = { id: 'P1', name: 'Club', kind: 'page', token: 'ptok' };
    const { f, calls } = fakeFetch([
      ['/P1/live_videos', 200, { id: 'L9', secure_stream_url: 'rtmps://live-api-s.facebook.com:443/rtmp/FB-xyz' }],
      ['/L9', 200, { permalink_url: '/club/videos/555/', success: true }],
    ]);
    const s = await startFacebook(page, 'Lions vs Tigers', f);
    expect(s.url).toBe('rtmps://live-api-s.facebook.com:443/rtmp/FB-xyz');
    const sent = new URLSearchParams(calls[0].body);
    expect(sent.get('status')).toBe('LIVE_NOW');
    expect(sent.get('access_token')).toBe('ptok');
    expect(sent.get('privacy')).toBeNull();
    // The watch link is the live's real address, not its id.
    expect(s.watchUrl).toBe('https://www.facebook.com/club/videos/555/');
    await s.end();
    expect(new URLSearchParams(calls[2].body).get('end_live_video')).toBe('true');
  });

  it('opens a profile live to everyone', async () => {
    const me: FbTarget = { id: 'U1', name: 'Moosa', kind: 'profile', token: 'utok' };
    const { f, calls } = fakeFetch([['/U1/live_videos', 200, { id: 'L1', secure_stream_url: 'rtmps://x/y' }]]);
    await startFacebook(me, 'Match', f);
    expect(new URLSearchParams(calls[0].body).get('privacy')).toBe('{"value":"EVERYONE"}');
  });

  it('maps an expired token and a missing permission', async () => {
    const page: FbTarget = { id: 'P1', name: 'Club', kind: 'page', token: 'ptok' };
    const a = fakeFetch([['/P1/live_videos', 400, { error: { code: 190, message: 'Session expired' } }]]);
    expect(((await startFacebook(page, 't', a.f).catch((x: unknown) => x)) as AccountError).reason).toBe('expired');
    const b = fakeFetch([['/P1/live_videos', 403, { error: { code: 200, message: 'Permissions error' } }]]);
    expect(((await startFacebook(page, 't', b.f).catch((x: unknown) => x)) as AccountError).reason).toBe('denied');
  });
});

describe('resuming a live broadcast', () => {
  it('checks YouTube by its saved ID, preserves its link, and rejects a completed broadcast', async () => {
    const { f, calls } = fakeFetch([
      ['/liveBroadcasts?part=status&id=B1', 200, { items: [{ status: { lifeCycleStatus: 'live' } }] }],
      ['/liveBroadcasts?part=status&id=B1', 200, { items: [{ status: { lifeCycleStatus: 'complete' } }] }],
    ]);
    await checkYouTubeResume('B1', 'tok', f);
    const session = resumeYouTube('B1', 'rtmp://youtube/ingest', 'https://youtu.be/B1', async () => 'tok', f);
    expect(session).toMatchObject({ id: 'B1', url: 'rtmp://youtube/ingest', watchUrl: 'https://youtu.be/B1' });
    await expect(checkYouTubeResume('B1', 'tok', f)).rejects.toMatchObject({ reason: 'broadcast-ended' });
    expect(calls.map((c) => c.method)).toEqual(['GET', 'GET']);
  });

  it('checks Facebook by its saved ID without creating a new live video', async () => {
    const page: FbTarget = { id: 'P1', name: 'Club', kind: 'page', token: 'ptok' };
    const { f, calls } = fakeFetch([
      ['/L1?fields=status', 200, { status: 'LIVE' }],
      ['/L1?fields=status', 200, { status: 'VOD' }],
    ]);
    await checkFacebookResume('L1', page, f);
    const session = resumeFacebook('L1', 'rtmps://facebook/ingest', 'https://www.facebook.com/watch/?v=L1', page, f);
    expect(session).toMatchObject({ id: 'L1', url: 'rtmps://facebook/ingest', watchUrl: 'https://www.facebook.com/watch/?v=L1' });
    await expect(checkFacebookResume('L1', page, f)).rejects.toMatchObject({ reason: 'broadcast-ended' });
    expect(calls.map((c) => c.method)).toEqual(['GET', 'GET']);
  });
});

describe('account messages', () => {
  it('are Roman Urdu and never raw', () => {
    for (const r of ['signin', 'expired', 'not-enabled', 'denied', 'no-target', 'network', 'other'] as const) {
      for (const p of ['YouTube', 'Facebook'] as const) {
        const text = accountText(p, new AccountError(r, 'HTTP 500 raw detail'));
        expect(text).not.toContain('HTTP');
        expect(text.length).toBeGreaterThan(20);
      }
    }
    expect(accountText('Facebook', new TypeError('Network request failed'))).toContain('internet');
  });
});
