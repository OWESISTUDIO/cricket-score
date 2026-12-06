import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { randomBase36 } from '@/live/random';

export interface BroadcastAd {
  id: string;
  name: string;
  kind: 'image' | 'video';
  uri: string;
}

export interface BroadcastAdsState {
  tickerOn: boolean;
  tickerText: string;
  tickerPos: 'top' | 'bottom';
  ads: BroadcastAd[];
  activeAdId: string | null;
  breakSlate: boolean;
}

const KEY = 'cwm:broadcast-ads';
const DEFAULT_TICKER = 'Live cricket match';
// The old default ticker started with this prefix and ended with a personal
// phone number. Installs that already saved it would keep showing it, so a
// stored ticker starting with this prefix is migrated to the new default.
// The prefix alone identifies it, so the number itself never appears here.
const LEGACY_TICKER_PREFIX = 'Live cricket match kelye rabta karen:';

let state: BroadcastAdsState = {
  tickerOn: false,
  tickerText: DEFAULT_TICKER,
  tickerPos: 'bottom',
  ads: [],
  activeAdId: null,
  breakSlate: false,
};

const listeners = new Set<() => void>();
let loaded = false;

function emit(): void {
  state = { ...state };
  for (const l of listeners) l();
}

function persist(): void {
  // activeAdId and breakSlate are transient live triggers; persist ticker & saved ads list.
  const toSave = {
    tickerOn: state.tickerOn,
    tickerText: state.tickerText,
    tickerPos: state.tickerPos,
    ads: state.ads,
  };
  void AsyncStorage.setItem(KEY, JSON.stringify(toSave)).catch(() => undefined);
}

export async function loadBroadcastAds(): Promise<void> {
  if (loaded) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<BroadcastAdsState>;
      const savedTicker = typeof p.tickerText === 'string' && p.tickerText.trim() ? p.tickerText : DEFAULT_TICKER;
      state = {
        ...state,
        tickerOn: typeof p.tickerOn === 'boolean' ? p.tickerOn : state.tickerOn,
        tickerText: savedTicker.startsWith(LEGACY_TICKER_PREFIX) ? DEFAULT_TICKER : savedTicker,
        tickerPos: p.tickerPos === 'top' || p.tickerPos === 'bottom' ? p.tickerPos : 'bottom',
        ads: Array.isArray(p.ads) ? p.ads.filter((a) => a && typeof a.id === 'string' && typeof a.uri === 'string') : [],
      };
      emit();
    }
    // Only a successful read counts: a failed read used to mark the store loaded before
    // the try, which blocked ads/ticker until the app restarted. Now the next call retries.
    loaded = true;
  } catch {
    // Keep defaults; loaded stays false so the next load call tries again.
  }
}

export function setTicker(patch: Partial<Pick<BroadcastAdsState, 'tickerOn' | 'tickerText' | 'tickerPos'>>): void {
  state = { ...state, ...patch };
  emit();
  persist();
}

export async function addBroadcastAd(ad: Omit<BroadcastAd, 'id'>): Promise<void> {
  await loadBroadcastAds();
  const id = `${String(Date.now())}-${randomBase36(4)}`;
  const directory = new Directory(Paths.document, 'broadcast-ads');
  directory.create({ idempotent: true, intermediates: true });
  const ext = /\.[a-z\d]{1,8}$/i.exec(ad.name)?.[0] ?? '';
  const file = new File(directory, id + ext);
  new File(ad.uri).copy(file);
  const created: BroadcastAd = { ...ad, id, uri: file.uri };
  state = { ...state, ads: [created, ...state.ads] };
  emit();
  persist();
}

export function removeBroadcastAd(id: string): void {
  const ad = state.ads.find((entry) => entry.id === id);
  if (ad?.uri.startsWith(new Directory(Paths.document, 'broadcast-ads').uri)) {
    try {
      new File(ad.uri).delete();
    } catch {
      // The file may have already been removed.
    }
  }
  state = {
    ...state,
    ads: state.ads.filter((a) => a.id !== id),
    activeAdId: state.activeAdId === id ? null : state.activeAdId,
  };
  emit();
  persist();
}

export function setActiveBroadcastAd(id: string | null): void {
  state = { ...state, activeAdId: id };
  emit();
}

export function setBreakSlate(on: boolean): void {
  state = { ...state, breakSlate: on };
  emit();
}

export function getBroadcastAds(): BroadcastAdsState {
  return state;
}

export function useBroadcastAds(): BroadcastAdsState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
