import { beforeEach, describe, expect, it, vi } from 'vitest';

// No disk and no native modules: an in-memory store, and expo-file-system stubbed out.
const disk = new Map<string, string>();
let getCalls = 0;
let failNextGet = false;
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => {
      getCalls += 1;
      if (failNextGet) {
        failNextGet = false;
        return Promise.reject(new Error('read failed'));
      }
      return Promise.resolve(disk.get(k) ?? null);
    },
    setItem: (k: string, v: string) => {
      disk.set(k, v);
      return Promise.resolve();
    },
    getAllKeys: () => Promise.resolve([...disk.keys()]),
    multiGet: (keys: string[]) => Promise.resolve(keys.map((k) => [k, disk.get(k) ?? null])),
    removeItem: (k: string) => {
      disk.delete(k);
      return Promise.resolve();
    },
  },
}));
vi.mock('expo-file-system', () => ({
  Directory: class {
    uri = 'file:///doc/broadcast-ads';
    constructor(..._args: unknown[]) {}
  },
  File: class {
    uri = '';
    constructor(..._args: unknown[]) {}
    copy(): void {}
    delete(): void {}
  },
  Paths: { document: {} },
}));

beforeEach(() => {
  disk.clear();
  getCalls = 0;
  failNextGet = false;
  vi.resetModules();
});

const KEY = 'cwm:broadcast-ads';

describe('loadBroadcastAds — a failed read must stay retryable', () => {
  it('loads saved ticker and ads, then does not re-read', async () => {
    disk.set(
      KEY,
      JSON.stringify({
        tickerOn: true,
        tickerText: 'Hello world',
        tickerPos: 'top',
        ads: [{ id: 'a1', name: 'A', kind: 'image', uri: 'file:///a.png' }],
      }),
    );
    const store = await import('../src/store/broadcastAds');
    await store.loadBroadcastAds();
    expect(store.getBroadcastAds().tickerText).toBe('Hello world');
    expect(store.getBroadcastAds().tickerPos).toBe('top');
    expect(store.getBroadcastAds().ads).toHaveLength(1);
    await store.loadBroadcastAds();
    expect(getCalls).toBe(1);
  });

  it('a failed read leaves the store retryable on the next load call', async () => {
    disk.set(
      KEY,
      JSON.stringify({ tickerOn: true, tickerText: 'Retry me', tickerPos: 'bottom', ads: [] }),
    );
    failNextGet = true;
    const store = await import('../src/store/broadcastAds');
    await store.loadBroadcastAds();
    // Defaults kept after the failure — but the store must not be stuck on them.
    expect(store.getBroadcastAds().tickerText).not.toBe('Retry me');
    await store.loadBroadcastAds();
    expect(store.getBroadcastAds().tickerText).toBe('Retry me');
    expect(getCalls).toBe(2);
  });

  it('malformed saved JSON is retryable once the data is fixed', async () => {
    disk.set(KEY, '{not json');
    const store = await import('../src/store/broadcastAds');
    await store.loadBroadcastAds();
    disk.set(KEY, JSON.stringify({ tickerOn: true, tickerText: 'Fixed', tickerPos: 'bottom', ads: [] }));
    await store.loadBroadcastAds();
    expect(store.getBroadcastAds().tickerText).toBe('Fixed');
    expect(getCalls).toBe(2);
  });

  it('migrates a stored old-default ticker (with a phone number) to the new generic default', async () => {
    disk.set(
      KEY,
      JSON.stringify({
        tickerOn: true,
        tickerText: 'Live cricket match kelye rabta karen: 03001234567',
        tickerPos: 'bottom',
        ads: [],
      }),
    );
    const store = await import('../src/store/broadcastAds');
    await store.loadBroadcastAds();
    expect(store.getBroadcastAds().tickerText).toBe('Live cricket match');
  });

  it('no saved data still marks the store loaded (nothing to retry)', async () => {
    const store = await import('../src/store/broadcastAds');
    await store.loadBroadcastAds();
    await store.loadBroadcastAds();
    expect(getCalls).toBe(1);
  });
});

describe('graphic sounds — the stream whooshes toggle', () => {
  it('is on by default, including for saves written before the setting existed', async () => {
    disk.set(KEY, JSON.stringify({ tickerOn: false, tickerText: 'Old save', tickerPos: 'bottom', ads: [] }));
    const store = await import('../src/store/broadcastAds');
    expect(store.getBroadcastAds().graphicSoundsOn).toBe(true);
    await store.loadBroadcastAds();
    expect(store.getBroadcastAds().graphicSoundsOn).toBe(true);
  });

  it('a saved off is honoured on load', async () => {
    disk.set(
      KEY,
      JSON.stringify({ tickerOn: false, tickerText: 'T', tickerPos: 'bottom', graphicSoundsOn: false, ads: [] }),
    );
    const store = await import('../src/store/broadcastAds');
    await store.loadBroadcastAds();
    expect(store.getBroadcastAds().graphicSoundsOn).toBe(false);
  });

  it('the setter flips the value and persists it', async () => {
    const store = await import('../src/store/broadcastAds');
    await store.loadBroadcastAds();
    store.setGraphicSoundsOn(false);
    expect(store.getBroadcastAds().graphicSoundsOn).toBe(false);
    const saved = JSON.parse(disk.get(KEY) ?? '{}') as { graphicSoundsOn?: unknown };
    expect(saved.graphicSoundsOn).toBe(false);
    store.setGraphicSoundsOn(true);
    expect(store.getBroadcastAds().graphicSoundsOn).toBe(true);
  });
});
