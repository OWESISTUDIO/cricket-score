import * as ed from '@noble/ed25519';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn() } }));
vi.mock('expo-application', () => ({ getAndroidId: () => 'test' }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

const { checkCode } = await import('../src/pro/license');

const b64url = (b: Uint8Array) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const priv = ed.utils.randomPrivateKey();
const pub = Buffer.from(ed.getPublicKey(priv)).toString('hex');
const make = (device: string, end: string) => `CWM1.${end}.${b64url(ed.sign(new TextEncoder().encode(`cwm-pro|${device}|${end}`), priv))}`;

describe('Pro activation codes', () => {
  it('accepts a code made for this phone, until its date', () => {
    const until = checkCode(make('K7PQ-2MXR-9D', '20991231'), 'K7PQ-2MXR-9D', pub);
    expect(until).toBe(Date.UTC(2099, 11, 31, 23, 59, 59));
  });

  it('refuses the same code on another phone, a changed date, or a made-up signature', () => {
    const code = make('K7PQ-2MXR-9D', '20991231');
    expect(checkCode(code, 'AAAA-BBBB-CC', pub)).toBeNull();
    expect(checkCode(code.replace('20991231', '21991231'), 'K7PQ-2MXR-9D', pub)).toBeNull();
    expect(checkCode('CWM1.20991231.' + 'A'.repeat(86), 'K7PQ-2MXR-9D', pub)).toBeNull();
    expect(checkCode('hello', 'K7PQ-2MXR-9D', pub)).toBeNull();
  });

  it('refuses a code signed by any key but the owner one', () => {
    expect(checkCode(make('K7PQ-2MXR-9D', '20991231'), 'K7PQ-2MXR-9D')).toBeNull();
  });
});

describe('a code from the owner admin page', () => {
  it('is accepted by the app for its phone, and only that phone', () => {
    const code = 'CWM1.20271121.RV_sjZ239JYSSl_fY73T2LDAw2WPf8AIXBnmK0aO4t0ecICV_0yh_eO8437J-QTeieuCDua1xPg-nD8GUkEkAA';
    expect(checkCode(code, 'K7PQ-2MXR-9D')).toBe(Date.UTC(2027, 10, 21, 23, 59, 59));
    expect(checkCode(code, 'K7PQ-2MXR-9E')).toBeNull();
  });
});
