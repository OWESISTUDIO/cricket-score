import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { GOOGLE, META } from './config';
import { AccountError } from './errors';
import { facebookTargets, type FbTarget } from './facebookApi';
import type { Privacy } from './youtubeApi';

/* ---------------------------------------------------------------------------------------------
 * YouTube: the phone's own Google sign-in. Google keeps the login; we only ask for a fresh token.
 * ------------------------------------------------------------------------------------------- */

let configured = false;
function google(): typeof GoogleSignin {
  if (!configured) {
    GoogleSignin.configure({ webClientId: GOOGLE.webClientId, scopes: GOOGLE.scopes });
    configured = true;
  }
  return GoogleSignin;
}

/** The connected Google account's email, or null. */
export async function youTubeAccount(): Promise<string | null> {
  try {
    const g = google();
    const now = g.getCurrentUser();
    if (now) return now.user.email;
    const s = await g.signInSilently();
    return s.type === 'success' ? s.data.user.email : null;
  } catch {
    return null;
  }
}

/** Opens Google's account chooser and asks for YouTube access. Null when the person backs out. */
export async function connectYouTube(): Promise<string | null> {
  const g = google();
  try {
    await g.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const r = await g.signIn();
    return isSuccessResponse(r) ? r.data.user.email : null;
  } catch (e) {
    throw new AccountError('signin', e instanceof Error ? e.message : '');
  }
}

export async function disconnectYouTube(): Promise<void> {
  try {
    await google().signOut();
  } catch {
    // already signed out
  }
}

export async function youTubeToken(): Promise<string> {
  const g = google();
  try {
    if (!g.getCurrentUser()) {
      const s = await g.signInSilently();
      if (s.type !== 'success') throw new AccountError('signin');
    }
    return (await g.getTokens()).accessToken;
  } catch (e) {
    if (e instanceof AccountError) throw e;
    throw new AccountError('signin', e instanceof Error ? e.message : '');
  }
}

/* ---------------------------------------------------------------------------------------------
 * Facebook: login in the browser, back to the app with a token. Tokens live in secure storage.
 * ------------------------------------------------------------------------------------------- */

const FB_TARGETS = 'cwm.fbTargets';
export const FB_REDIRECT = `fb${META.appId}://authorize`;

async function readTargets(): Promise<FbTarget[]> {
  try {
    const raw = await SecureStore.getItemAsync(FB_TARGETS);
    return raw ? (JSON.parse(raw) as FbTarget[]) : [];
  } catch {
    return [];
  }
}

export function facebookSaved(): Promise<FbTarget[]> {
  return readTargets();
}

/** Logs in through Facebook, then lists the profile and Pages. Null when the person backs out. */
export async function connectFacebook(): Promise<FbTarget[] | null> {
  const state = Crypto.randomUUID();
  const params = new URLSearchParams({ client_id: META.appId, redirect_uri: FB_REDIRECT, response_type: 'token', state });
  if (META.configId) params.set('config_id', META.configId);
  else params.set('scope', META.scopes.join(','));
  const r = await WebBrowser.openAuthSessionAsync(`https://www.facebook.com/v22.0/dialog/oauth?${params.toString()}`, FB_REDIRECT);
  if (r.type !== 'success') return null;
  const back = new URLSearchParams(r.url.includes('#') ? r.url.split('#')[1] : (r.url.split('?')[1] ?? ''));
  if (back.get('error')) throw new AccountError(back.get('error') === 'access_denied' ? 'denied' : 'signin', back.get('error_description') ?? '');
  const token = back.get('access_token');
  if (!token || back.get('state') !== state) throw new AccountError('signin');
  const targets = await facebookTargets(token);
  await SecureStore.setItemAsync(FB_TARGETS, JSON.stringify(targets));
  return targets;
}

export async function disconnectFacebook(): Promise<void> {
  await SecureStore.deleteItemAsync(FB_TARGETS).catch(() => undefined);
}

/* ---------------------------------------------------------------------------------------------
 * Where to go live (no secrets): per platform off / account / stream key, plus small choices.
 * ------------------------------------------------------------------------------------------- */

export type Route = 'off' | 'account' | 'key';
export interface LivePlan {
  youtube: Route;
  facebook: Route;
  privacy: Privacy;
  fbTargetId: string;
}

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
