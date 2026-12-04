import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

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
const DEFAULT_TICKER = 'Live cricket match kelye rabta karen: 03214929041';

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
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return;
    const p = JSON.parse(raw) as Partial<BroadcastAdsState>;
    state = {
      ...state,
      tickerOn: typeof p.tickerOn === 'boolean' ? p.tickerOn : state.tickerOn,
      tickerText: typeof p.tickerText === 'string' && p.tickerText.trim() ? p.tickerText : DEFAULT_TICKER,
      tickerPos: p.tickerPos === 'top' || p.tickerPos === 'bottom' ? p.tickerPos : 'bottom',
      ads: Array.isArray(p.ads) ? p.ads.filter((a) => a && typeof a.id === 'string' && typeof a.uri === 'string') : [],
    };
    emit();
  } catch {
    // Keep defaults.
  }
}

export function setTicker(patch: Partial<Pick<BroadcastAdsState, 'tickerOn' | 'tickerText' | 'tickerPos'>>): void {
  state = { ...state, ...patch };
  emit();
  persist();
}

export async function addBroadcastAd(ad: Omit<BroadcastAd, 'id'>): Promise<void> {
  await loadBroadcastAds();
  const id = `${String(Date.now())}-${Math.random().toString(36).slice(2, 6)}`;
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
