import { ingestUrls, type StreamKeys } from '@/store/streamKeys';
import { facebookSaved, youTubeToken } from './auth';
import type { LivePlan } from './plan';
import { AccountError, accountText } from './errors';
import { startFacebook } from './facebookApi';
import { startYouTube, type LiveSession } from './youtubeApi';

export interface Prepared {
  /** YouTube and Facebook addresses ('' where that one is off or failed). */
  urls: [string, string];
  /** Lives made through an account, to end when streaming stops. */
  sessions: LiveSession[];
  /** One plain line per platform that could not be prepared. */
  problems: string[];
  /** Where people watch (YouTube, Facebook), when the live was made through an account. */
  watch: [string, string];
}

/**
 * Works out where the video goes: a stream key is used as it is; a connected account first
 * creates the live on YouTube / Facebook. One platform failing never stops the other.
 */
export async function prepareLive(plan: LivePlan, keys: StreamKeys, title: string): Promise<Prepared> {
  const urls: [string, string] = ['', ''];
  const sessions: LiveSession[] = [];
  const problems: string[] = [];
  const watch: [string, string] = ['', ''];
  const keyed = ingestUrls(keys);
  if (plan.youtube === 'key') urls[0] = keyed[0];
  if (plan.facebook === 'key') urls[1] = keyed[1];
  if (plan.youtube === 'account') {
    try {
      const s = await startYouTube(await youTubeToken(), { title, privacy: plan.privacy });
      sessions.push(s);
      urls[0] = s.url;
      watch[0] = s.watchUrl;
    } catch (e) {
      problems.push(accountText('YouTube', e));
    }
  }
  if (plan.facebook === 'account') {
    try {
      const target = (await facebookSaved()).find((t) => t.id === plan.fbTargetId);
      if (!target) throw new AccountError('no-target');
      const s = await startFacebook(target, title, fetch, plan.fbPrivacy ?? 'EVERYONE');
      sessions.push(s);
      urls[1] = s.url;
      watch[1] = s.watchUrl;
    } catch (e) {
      problems.push(accountText('Facebook', e));
    }
  }
  return { urls, sessions, problems, watch };
}
