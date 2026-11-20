import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Privacy } from './youtubeApi';

/* ---------------------------------------------------------------------------------------------
 * Where to go live (no secrets): per platform off / account / stream key, plus small choices.
 * ------------------------------------------------------------------------------------------- */

export type Route = 'off' | 'account' | 'key';
export interface LivePlan {
  youtube: Route;
  facebook: Route;
  privacy: Privacy;
  fbTargetId: string;
  /** Stream height: 1080 (Full HD, needs good upload) or 720 (weak network). */
  quality?: 720 | 1080;
  /** The video's way round: horizontal (TV) or vertical (phone/Reels). The screen locks to it. */
  way?: 'landscape' | 'portrait';
  /** Phone microphone in the live (ground sound, commentary from the speaker). */
  mic?: boolean;
  /** Who sees a Facebook profile live (a Page live is always public). */
  fbPrivacy?: FbPrivacy;
  /** How big the scoreboard sits on the video. */
  barSize?: 'small' | 'medium';
  /** Record the match on the phone while live (for highlights, reels and replays). */
  record?: boolean;
  /** When the camera closes, save the whole recorded match to the gallery. */
  saveFull?: boolean;
}

export type FbPrivacy = 'EVERYONE' | 'ALL_FRIENDS' | 'SELF';

const PLAN = 'cwm:livePlan';

export async function loadPlan(hasKey: { youtube: boolean; facebook: boolean }): Promise<LivePlan> {
  try {
    const raw = await AsyncStorage.getItem(PLAN);
    if (raw) return { youtube: 'off', facebook: 'off', privacy: 'public', fbTargetId: '', ...(JSON.parse(raw) as Partial<LivePlan>) };
  } catch {
    // fall through to the default
  }
  return { youtube: hasKey.youtube ? 'key' : 'off', facebook: hasKey.facebook ? 'key' : 'off', privacy: 'public', fbTargetId: '' };
}

export async function savePlan(p: LivePlan): Promise<void> {
  await AsyncStorage.setItem(PLAN, JSON.stringify(p));
}
