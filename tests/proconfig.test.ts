import * as ed from '@noble/ed25519';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { BROKERS } from '../src/live/sync';
import { PRO_CONFIG_TOPIC } from '../src/pro/publicConfig';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn() } }));
vi.mock('expo-application', () => ({ getAndroidId: () => 'test' }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

// Throwaway keypair standing in for the owner's key in the startProConfig tests: the
// module verifies broker payloads against PRO_PUBLIC_KEY, so the tests swap that constant
// for this test public key (mock below) and sign with the matching test private key.
// Never the owner's real key, and unrelated to the random keypair used above.
const ownerTestKeys = vi.hoisted(() => ({
  privHex: '31bca0ebac1cd7f52833acd79ea1b9beed6e792ab503ab90a059004f86ffb313',
  pubHex: '5d876aec4d42afc416292dccb52f74c0cc351e0a54df685026b90e6eb076a685',
}));
vi.mock('../src/pro/publicConfig', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/pro/publicConfig')>();
  return { ...real, PRO_PUBLIC_KEY: ownerTestKeys.pubHex };
});

interface FakeMqttOptions {
  url: string;
  clientId: string;
  onMessage?: (topic: string, payload: string) => void;
}
interface FakeMqttClient {
  options: FakeMqttOptions;
  subscribe: Mock;
  close: Mock;
}
const mqttFakes = vi.hoisted(() => ({ created: [] as FakeMqttClient[] }));
vi.mock('../src/live/mqtt', () => ({
  MqttClient: class {
    options: FakeMqttOptions;
    subscribe = vi.fn();
    close = vi.fn();
    constructor(options: FakeMqttOptions) {
      this.options = options;
      mqttFakes.created.push(this as unknown as FakeMqttClient);
    }
  },
}));

const { readSigned, isDeviceRevoked } = await import('../src/pro/config');

const b64url = (b: Uint8Array) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const priv = ed.utils.randomPrivateKey();
const pub = Buffer.from(ed.getPublicKey(priv)).toString('hex');
const signed = (c: string) => JSON.stringify({ c, s: b64url(ed.sign(new TextEncoder().encode(c), priv)) });

describe('prices from the owner', () => {
  const cfg = JSON.stringify({ v: 1, issued: 5, plans: [{ days: 30, price: 'Rs 700', label: '1 month' }], pay: { jazzcash: '0300' } });

  it('takes a config signed by the owner key', () => {
    expect(readSigned(signed(cfg), pub)?.plans[0]?.price).toBe('Rs 700');
  });

  it('refuses a changed price or another key', () => {
    const tampered = JSON.parse(signed(cfg)) as { c: string; s: string };
    tampered.c = tampered.c.replace('Rs 700', 'Rs 1');
    expect(readSigned(JSON.stringify(tampered), pub)).toBeNull();
    expect(readSigned(signed(cfg))).toBeNull();
    expect(readSigned('nonsense', pub)).toBeNull();
  });

  it('detects revoked device codes case-insensitively', () => {
    const withRevoke = readSigned(
      signed(JSON.stringify({ v: 1, issued: 6, plans: [], pay: {}, revoked: ['AB12-CD34-EF'] })),
      pub,
    )!;
    expect(isDeviceRevoked('ab12-cd34-ef', withRevoke)).toBe(true);
    expect(isDeviceRevoked('AAAA-BBBB-CC', withRevoke)).toBe(false);
  });
});

describe('startProConfig', () => {
  const ownerPriv = Uint8Array.from(ownerTestKeys.privHex.match(/../g) ?? [], (h) => parseInt(h, 16));
  const brokerSigned = (c: string) =>
    JSON.stringify({ c, s: b64url(ed.sign(new TextEncoder().encode(c), ownerPriv)) });
  const cfgPayload = (issued: number, revoked: string[]) =>
    brokerSigned(JSON.stringify({ v: 1, issued, plans: [], pay: {}, revoked }));
  const deliver = (payload: string) => {
    for (const c of mqttFakes.created) c.options.onMessage?.(PRO_CONFIG_TOPIC, payload);
  };

  beforeEach(() => {
    vi.resetModules();
    mqttFakes.created.length = 0;
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // A fresh module per test: startProConfig's guard and current config are module state.
  // The storage mock is re-imported after resetModules so the test holds the same mock
  // functions the fresh module uses.
  async function fresh() {
    const storage = (await import('@react-native-async-storage/async-storage')).default as unknown as {
      getItem: Mock;
      setItem: Mock;
    };
    storage.getItem.mockResolvedValue(null);
    storage.setItem.mockResolvedValue(undefined);
    const mod = await import('../src/pro/config');
    return { storage, mod };
  }

  it('second startProConfig call creates no extra clients', async () => {
    const { mod } = await fresh();
    const first = mod.startProConfig();
    const second = mod.startProConfig();
    await Promise.all([first, second]);
    expect(mqttFakes.created.length).toBe(BROKERS.length);
    for (const c of mqttFakes.created) expect(c.subscribe).toHaveBeenCalledWith(PRO_CONFIG_TOPIC);
    await vi.advanceTimersByTimeAsync(5000);
    expect(mqttFakes.created.length).toBe(BROKERS.length);
  });

  it('fresh install applies the newest config seen in the window, not the first', async () => {
    const { storage, mod } = await fresh();
    await mod.startProConfig();
    deliver(cfgPayload(5, ['DEV-5']));
    deliver(cfgPayload(10, ['DEV-10']));
    // Nothing applied yet: the window is still collecting.
    expect(mod.isDeviceRevoked('DEV-5')).toBe(false);
    expect(mod.isDeviceRevoked('DEV-10')).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(mod.isDeviceRevoked('DEV-10')).toBe(true);
    expect(mod.isDeviceRevoked('DEV-5')).toBe(false);
    expect(storage.setItem).toHaveBeenCalledWith('cwm:pro-config', cfgPayload(10, ['DEV-10']));
    expect(storage.setItem).not.toHaveBeenCalledWith('cwm:pro-config', cfgPayload(5, ['DEV-5']));
  });

  it('a stale retained config does not overwrite a newer one already applied', async () => {
    const { storage, mod } = await fresh();
    await mod.startProConfig();
    deliver(cfgPayload(10, ['DEV-10']));
    await vi.advanceTimersByTimeAsync(5000);
    expect(mod.isDeviceRevoked('DEV-10')).toBe(true);
    storage.setItem.mockClear();
    deliver(cfgPayload(5, ['DEV-5']));
    expect(mod.isDeviceRevoked('DEV-10')).toBe(true);
    expect(mod.isDeviceRevoked('DEV-5')).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('a newer config arriving later still applies', async () => {
    const { mod } = await fresh();
    await mod.startProConfig();
    deliver(cfgPayload(10, ['DEV-10']));
    await vi.advanceTimersByTimeAsync(5000);
    expect(mod.isDeviceRevoked('DEV-10')).toBe(true);
    deliver(cfgPayload(12, ['DEV-12']));
    expect(mod.isDeviceRevoked('DEV-12')).toBe(true);
    expect(mod.isDeviceRevoked('DEV-10')).toBe(false);
  });

  it('a saved config applies at once, without waiting for the window', async () => {
    const { storage, mod } = await fresh();
    storage.getItem.mockResolvedValue(cfgPayload(7, ['DEV-7']));
    await mod.startProConfig();
    expect(mod.isDeviceRevoked('DEV-7')).toBe(true);
    // And a newer broker config still applies immediately, not after the window.
    deliver(cfgPayload(10, ['DEV-10']));
    expect(mod.isDeviceRevoked('DEV-10')).toBe(true);
    expect(mod.isDeviceRevoked('DEV-7')).toBe(false);
  });

  it('a revoked device with a valid code is not Pro', async () => {
    const { storage, mod } = await fresh();
    const license = await import('../src/pro/license');
    const device = await license.deviceCode();
    // Activation code for this phone, signed with the same throwaway owner test key
    // the mocked PRO_PUBLIC_KEY stands for — same shape as a real owner code.
    const end = '20991231';
    const code = `CWM1.${end}.${b64url(ed.sign(new TextEncoder().encode(`cwm-pro|${device}|${end}`), ownerPriv))}`;
    storage.getItem.mockImplementation(async (key: string) => (key === 'cwm:pro' ? code : null));
    await mod.startProConfig();
    // Before the signed config arrives the code is still good: the phone has no
    // revocation on record yet.
    expect((await license.refreshPro()).active).toBe(true);
    deliver(cfgPayload(10, [device]));
    await vi.advanceTimersByTimeAsync(5000);
    const state = await license.refreshPro();
    expect(state.active).toBe(false);
    expect(state.revoked).toBe(true);
    expect(state.device).toBe(device);
    expect(await license.activate(code)).toBe('This phone access has been paused by the owner. Contact support.');
  });
});
