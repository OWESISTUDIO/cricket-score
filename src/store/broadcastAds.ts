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

/** Where the persistent sponsor logo (the channel-style bug) sits on the live picture. */
export type SponsorBugCorner = 'tl' | 'tr';

export interface BroadcastAdsState {
  tickerOn: boolean;
  tickerText: string;
  tickerPos: 'top' | 'bottom';
  /** Where the host dragged the ticker on the camera picture, as fractions of the
   * frame (0..1 from the top-left). Set by a drag it wins over tickerPos; picking
   * Top/Bottom in the controls again clears it back to the edge it names. */
  tickerSpot: { x: number; y: number } | null;
  /** Whoosh sounds in the stream when a graphic is shown or hidden (Broadcast
   * Controls toggle; the camera phone's native side plays them, the phone
   * itself stays silent). On unless the host turns them off. */
  graphicSoundsOn: boolean;
  ads: BroadcastAd[];
  activeAdId: string | null;
  breakSlate: boolean;
  /**
   * The sponsor logo shown in a corner of the live picture the whole time (like
   * a TV channel bug), chosen from the image ads. Null = no bug. A preference,
   * so it is persisted with the ticker and the ads list.
   */
  sponsorBugAdId: string | null;
  sponsorBugCorner: SponsorBugCorner;
  /**
   * Whether the end-of-over graphic appears on its own after each completed
   * over. On by default; the organizer can turn it off (Broadcast Controls or
   * the camera Graphics sheet) and it then never auto-appears. A preference,
   * so it is persisted like the ticker.
   */
  endOfOverGraphic: boolean;
  /**
   * Whether the innings break cycles from the break slate into the just-finished
   * innings' highlights reel (item 33). Off by default — the slate alone is the
   * classic behaviour; turning this on only matters while the slate is up. A
   * preference, persisted like the ticker.
   */
  breakHighlights: boolean;
  /**
   * Whether the stream ticker also carries the scores of other live matches
   * in the same tournament (item 51), read from the public live directory.
   * Off by default; a preference, persisted like the ticker.
   */
  tickerScores: boolean;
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
  tickerSpot: null,
  graphicSoundsOn: true,
  ads: [],
  activeAdId: null,
  breakSlate: false,
  sponsorBugAdId: null,
  sponsorBugCorner: 'tr',
  endOfOverGraphic: true,
  breakHighlights: false,
  tickerScores: false,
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
    tickerSpot: state.tickerSpot,
    graphicSoundsOn: state.graphicSoundsOn,
    ads: state.ads,
    sponsorBugAdId: state.sponsorBugAdId,
    sponsorBugCorner: state.sponsorBugCorner,
    endOfOverGraphic: state.endOfOverGraphic,
    breakHighlights: state.breakHighlights,
    tickerScores: state.tickerScores,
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
        tickerSpot:
          p.tickerSpot && typeof p.tickerSpot.x === 'number' && typeof p.tickerSpot.y === 'number'
            ? { x: Math.min(1, Math.max(0, p.tickerSpot.x)), y: Math.min(1, Math.max(0, p.tickerSpot.y)) }
            : null,
        graphicSoundsOn: typeof p.graphicSoundsOn === 'boolean' ? p.graphicSoundsOn : state.graphicSoundsOn,
        ads: Array.isArray(p.ads) ? p.ads.filter((a) => a && typeof a.id === 'string' && typeof a.uri === 'string') : [],
        sponsorBugAdId: typeof p.sponsorBugAdId === 'string' ? p.sponsorBugAdId : null,
        sponsorBugCorner: p.sponsorBugCorner === 'tl' || p.sponsorBugCorner === 'tr' ? p.sponsorBugCorner : 'tr',
        endOfOverGraphic: typeof p.endOfOverGraphic === 'boolean' ? p.endOfOverGraphic : true,
        breakHighlights: typeof p.breakHighlights === 'boolean' ? p.breakHighlights : false,
        tickerScores: typeof p.tickerScores === 'boolean' ? p.tickerScores : false,
      };
      // A bug whose ad is gone (deleted on another visit, an older save) is no bug at all.
      if (state.sponsorBugAdId && !state.ads.some((a) => a.id === state.sponsorBugAdId && a.kind === 'image')) {
        state = { ...state, sponsorBugAdId: null };
      }
      emit();
    }
    // Only a successful read counts: a failed read used to mark the store loaded before
    // the try, which blocked ads/ticker until the app restarted. Now the next call retries.
    loaded = true;
  } catch {
    // Keep defaults; loaded stays false so the next load call tries again.
  }
}

export function setGraphicSoundsOn(on: boolean): void {
  state = { ...state, graphicSoundsOn: on };
  emit();
  persist();
}

export function setTicker(patch: Partial<Pick<BroadcastAdsState, 'tickerOn' | 'tickerText' | 'tickerPos' | 'tickerSpot'>>): void {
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
  // A sponsor image's background comes off at import, like a team logo
  // (FAISAL, 2026-12-09) — the cleaned PNG is stored beside it as
  // `<id>-clean.png`, so the corner bug never shows as a white box. A video,
  // a photo-like background, or a platform without a cleaner keeps the file
  // as picked; the add never fails over it.
  let uri = file.uri;
  if (ad.kind === 'image') {
    try {
      const { cleanLogoBackground } = await import('../team/logoBgClean');
      const cleaned = await cleanLogoBackground(uri);
      if (cleaned !== uri) {
        if (cleaned.startsWith('file://')) {
          const cleanFile = new File(directory, `${id}-clean.png`);
          new File(cleaned).copy(cleanFile);
          new File(uri).delete();
          uri = cleanFile.uri;
        } else {
          new File(uri).delete();
          uri = cleaned;
        }
      }
    } catch {
      // Keep the file as picked.
    }
  }
  const created: BroadcastAd = { ...ad, id, uri };
  state = { ...state, ads: [created, ...state.ads] };
  emit();
  persist();
}

/** Swaps one saved ad's image for another (the logo-background migration). */
export function updateBroadcastAdUri(id: string, uri: string): void {
  if (!state.ads.some((a) => a.id === id)) return;
  state = { ...state, ads: state.ads.map((a) => (a.id === id ? { ...a, uri } : a)) };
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
    sponsorBugAdId: state.sponsorBugAdId === id ? null : state.sponsorBugAdId,
  };
  emit();
  persist();
}

/** Chooses (or clears) the corner sponsor logo, and which corner it sits in. */
export function setSponsorBug(patch: { adId?: string | null; corner?: SponsorBugCorner }): void {
  state = {
    ...state,
    ...(patch.adId !== undefined ? { sponsorBugAdId: patch.adId } : {}),
    ...(patch.corner !== undefined ? { sponsorBugCorner: patch.corner } : {}),
  };
  emit();
  persist();
}

/** Turns the automatic end-of-over graphic on or off (persisted; off means it never auto-appears). */
export function setEndOfOverGraphic(on: boolean): void {
  state = { ...state, endOfOverGraphic: on };
  emit();
  persist();
}

/** Turns break-time highlights on or off (persisted; only matters while the break slate is up). */
export function setBreakHighlights(on: boolean): void {
  state = { ...state, breakHighlights: on };
  emit();
  persist();
}

/** Turns tournament scores in the ticker on or off (persisted; item 51). */
export function setTickerScores(on: boolean): void {
  state = { ...state, tickerScores: on };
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
