import { describe, expect, it } from 'vitest';
import { applyCommand, STALE } from '../src/team/apply';
import { CommandGate, helperRoleFor, joinCode, lockCam, lockCameraAds, newSecret, openCam, openCameraAds, parseJoinCode, signCommand, teamKeys } from '../src/team/protocol';

const bytes = (n: number, seed = 1) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + seed * 11) % 256);

describe('join code', () => {
  it('round-trips and forgives case, spaces and dashes', () => {
    const secret = newSecret((n) => bytes(n));
    expect(secret).toHaveLength(10);
    const code = joinCode('K7M3PX', secret);
    expect(parseJoinCode(code)).toEqual({ liveCode: 'K7M3PX', secret });
    expect(parseJoinCode(` ${code.toLowerCase().replace('-', ' ')} `)).toEqual({ liveCode: 'K7M3PX', secret });
  });

  it('refuses a watch code alone or junk', () => {
    expect(parseJoinCode('K7M3PX')).toBeNull();
    expect(parseJoinCode('K7M3PX-ABC')).toBeNull();
    expect(parseJoinCode('K7M3PX-ABCDEFGH0O')).toBeNull();
  });

  it('gives the helper the other part', () => {
    expect(helperRoleFor('both')).toBe('score');
    expect(helperRoleFor('score')).toBe('camera');
  });
});

describe('signed commands', () => {
  const keys = teamKeys('K7M3PX', 'ABCDEFGHJK');

  it('takes a good command once', () => {
    const gate = new CommandGate(keys);
    const c = signCommand(keys, { op: 'ball', base: 12, ev: { type: 'ball', runs: 4, boundary: true } }, 'n1', 1000);
    const wire = JSON.parse(JSON.stringify(c)) as unknown;
    expect(gate.check(wire, 1500)?.op).toBe('ball');
    expect(gate.check(wire, 1600)).toBeNull();
  });

  it('refuses a wrong secret, a changed ball and an old command', () => {
    const gate = new CommandGate(keys);
    const stranger = signCommand(teamKeys('K7M3PX', 'ZZZZZZZZZZ'), { op: 'undo', base: 3 }, 'n2', 1000);
    expect(gate.check(stranger, 1000)).toBeNull();
    const c = signCommand(keys, { op: 'ball', base: 3, ev: { type: 'ball', runs: 1 } }, 'n3', 1000);
    expect(gate.check({ ...c, ev: { type: 'ball', runs: 6 } }, 1000)).toBeNull();
    expect(gate.check(signCommand(keys, { op: 'hello' }, 'n4', 1000), 1000 + 10 * 60_000)).toBeNull();
  });
});

describe('locked stream address', () => {
  const keys = teamKeys('K7M3PX', 'ABCDEFGHJK');
  const order = { urls: ['rtmp://a.rtmp.youtube.com/live2/key', ''] as [string, string], live: true, at: 5 };

  it('opens with the same secret only', () => {
    const wire = lockCam(keys, order, bytes(24, 3));
    expect(wire).not.toContain('youtube');
    expect(openCam(keys, wire)).toEqual(order);
    expect(openCam(teamKeys('K7M3PX', 'ZZZZZZZZZZ'), wire)).toBeNull();
    expect(openCam(teamKeys('AAAAAA', 'ABCDEFGHJK'), wire)).toBeNull();
    expect(openCam(keys, 'not json')).toBeNull();
  });
});

describe('owner applies helper commands', () => {
  const keys = teamKeys('K7M3PX', 'ABCDEFGHJK');
  const setup = () => {
    const log: string[] = [];
    let n = 5;
    return {
      log,
      deps: {
        count: () => n,
        record: async (ev: { type: string }) => {
          log.push(`record ${ev.type}`);
          n += 1;
          return null;
        },
        undo: async () => {
          log.push('undo');
          n -= 1;
        },
        camera: (ask: string) => log.push(`cam ${ask}`),
        suggestSpeed: (speedKmh: number, confidence: string, at: number) => log.push(`speed ${String(speedKmh)} ${confidence} ${String(at)}`),
        announceCamera: (cameraId: string, ip: string, port: number) => log.push(`camera ${cameraId} ${ip}:${String(port)}`),
        reportAngle: (cameraId: string, angle: number, feed: string, fps?: number, kbps?: number) => log.push(`angle ${cameraId} ${String(angle)} ${feed} ${String(fps ?? '')} ${String(kbps ?? '')}`.trim()),
      },
    };
  };

  it('takes a ball made on the same score, and turns away a stale one', async () => {
    const { log, deps } = setup();
    const ok = await applyCommand(signCommand(keys, { op: 'ball', base: 5, ev: { type: 'ball', runs: 1 } }, 'a'), deps);
    expect(ok.ok).toBe(true);
    const stale = await applyCommand(signCommand(keys, { op: 'ball', base: 5, ev: { type: 'ball', runs: 1 } }, 'b'), deps);
    expect(stale).toEqual({ ok: false, why: STALE });
    expect(log).toEqual(['record ball']);
  });

  it('undoes only on the same score, and passes camera asks on', async () => {
    const { log, deps } = setup();
    expect((await applyCommand(signCommand(keys, { op: 'undo', base: 4 }, 'c'), deps)).ok).toBe(false);
    expect((await applyCommand(signCommand(keys, { op: 'undo', base: 5 }, 'd'), deps)).ok).toBe(true);
    await applyCommand(signCommand(keys, { op: 'cam', cam: 'request' }, 'e'), deps);
    expect(log).toEqual(['undo', 'cam request']);
  });

  it('says so when the match is gone', async () => {
    const { deps } = setup();
    const r = await applyCommand(signCommand(keys, { op: 'hello' }, 'f'), { ...deps, count: () => null });
    expect(r.ok).toBe(false);
  });

  it('passes an auto-measured speed on, and turns away an implausible one', async () => {
    const { log, deps } = setup();
    const ok = await applyCommand(signCommand(keys, { op: 'speed', speedKmh: 132, confidence: 'high', at: Date.now() }, 'g'), deps);
    expect(ok.ok).toBe(true);
    expect(log).toEqual([expect.stringMatching(/^speed 132 high /)]);
    const bad = await applyCommand(signCommand(keys, { op: 'speed', speedKmh: 250, confidence: 'high', at: Date.now() }, 'h'), deps);
    expect(bad.ok).toBe(false);
  });
});

describe('paired sponsor and replay controls', () => {
  const keys = teamKeys('K7M3PX', 'ABCDEFGHJK');

  it('sends private ad labels and the active selection without exposing a file URI to the scoring phone', () => {
    const media = { id: 'ad-1', name: 'Sponsor Lahore', kind: 'video' as const, uri: 'file:///private/clip.mp4' };
    const wire = lockCameraAds(keys, { ads: [media], active: 'ad-1' }, bytes(24, 6));
    expect(wire).not.toContain(media.name);
    expect(JSON.stringify(openCam(keys, wire))).not.toContain(media.uri);
    expect(openCameraAds(keys, wire)).toEqual({ ads: [{ id: media.id, name: media.name, kind: media.kind }], active: media.id });
    expect(openCameraAds(teamKeys('K7M3PX', 'ZZZZZZZZZZ'), wire)).toBeNull();
  });

  it('preserves ad hide and replay stop without sending a new connection order', () => {
    const order = { urls: ['', ''] as [string, string], live: true, at: 10, transportAt: 6, replayAt: 7, replayStopAt: 9, adPick: { id: null, at: 10 } };
    expect(openCam(keys, lockCam(keys, order, bytes(24, 7)))).toEqual(order);
  });
});
