import * as ed from '@noble/ed25519';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn() } }));
vi.mock('expo-application', () => ({ getAndroidId: () => 'test' }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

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
      signed(JSON.stringify({ v: 1, issued: 6, plans: [], pay: {}, revoked: ['K7PQ-2MXR-9D'] })),
      pub,
    )!;
    expect(isDeviceRevoked('k7pq-2mxr-9d', withRevoke)).toBe(true);
    expect(isDeviceRevoked('AAAA-BBBB-CC', withRevoke)).toBe(false);
  });
});
