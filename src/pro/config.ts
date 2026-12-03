import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ed from '@noble/ed25519';
import { useSyncExternalStore } from 'react';
import { MqttClient } from '@/live/mqtt';
import { BROKERS, randomId } from '@/live/sync';
import { refreshPro, registerRevokeCheck } from './license';
import { DEFAULT_CONFIG, PRO_CONFIG_TOPIC, PRO_PUBLIC_KEY, type ProConfig } from './publicConfig';

/**
 * Prices and how to pay, set by the owner from the Admin page whenever they like. The page
 * signs it with the owner's private key and leaves it on the relays; the app takes it only if
 * the signature is the owner's, so nobody else can change a price or a payment number.
 */
export { DEFAULT_CONFIG, type ProConfig } from './publicConfig';
const KEY = 'cwm:pro-config';

const fromHex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));
const fromB64url = (s: string): Uint8Array => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = globalThis.atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
};

/** A signed config as published: the exact JSON text and the signature over it. */
export function readSigned(payload: string, publicKey = PRO_PUBLIC_KEY): ProConfig | null {
  try {
    const { c, s } = JSON.parse(payload) as { c?: string; s?: string };
    if (typeof c !== 'string' || typeof s !== 'string') return null;
    if (!ed.verify(fromB64url(s), new TextEncoder().encode(c), fromHex(publicKey))) return null;
    const cfg = JSON.parse(c) as ProConfig;
    return cfg.v === 1 && Number.isSafeInteger(cfg.issued) && Array.isArray(cfg.plans) ? cfg : null;
  } catch {
    return null;
  }
}

let config: ProConfig = DEFAULT_CONFIG;
const listeners = new Set<() => void>();

/** True if the signed ProConfig lists this phone code as revoked. */
export function isDeviceRevoked(device: string, cfg: ProConfig = config): boolean {
  const clean = device.trim().toUpperCase();
  if (!clean || !Array.isArray(cfg.revoked)) return false;
  return cfg.revoked.some((r) => typeof r === 'string' && r.trim().toUpperCase() === clean);
}

registerRevokeCheck((device) => isDeviceRevoked(device));

const set = (c: ProConfig) => {
  config = c;
  for (const l of listeners) l();
  void refreshPro();
};

/** Loads the saved config, then listens for a newer one on the relays. */
export async function startProConfig(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    const c = saved ? readSigned(saved) : null;
    if (c) set(c);
  } catch {
    // Keep the defaults.
  }
  for (const url of BROKERS) {
    const client = new MqttClient({
      url,
      clientId: randomId('cwm-p'),
      onMessage: (_topic, payload) => {
        const c = readSigned(payload);
        if (c && c.issued > config.issued) {
          set(c);
          void AsyncStorage.setItem(KEY, payload);
        }
      },
    });
    client.subscribe(PRO_CONFIG_TOPIC);
  }
}

export function useProConfig(): ProConfig {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => config,
  );
}
