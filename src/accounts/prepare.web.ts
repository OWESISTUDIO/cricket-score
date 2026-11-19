import type { LivePlan } from './plan';
import type { Prepared } from './prepare';
import { ingestUrls, type StreamKeys } from '@/store/streamKeys';

export type { Prepared } from './prepare';

/** In a browser only stream keys can be used; connected accounts live in the phone app. */
export function prepareLive(plan: LivePlan, keys: StreamKeys): Promise<Prepared> {
  const keyed = ingestUrls(keys);
  const problems: string[] = [];
  if (plan.youtube === 'account' || plan.facebook === 'account') problems.push('Account se live sirf phone ki app mein hota hai. Browser mein stream key istemal karein.');
  return Promise.resolve({ urls: [plan.youtube === 'key' ? keyed[0] : '', plan.facebook === 'key' ? keyed[1] : ''], sessions: [], problems, watch: ['', ''] });
}
