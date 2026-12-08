import { loadStreamKeys, saveStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { savePlan, type LivePlan } from './plan';

export interface LiveSetupSave {
  /** The destination saved, but the stream keys could not be written — a line to show the user. */
  keysWarning: string | null;
}

/**
 * Saves the "Go live to" choices. The PLAN goes first and on its own: it is the destination the
 * Go Live gate reads, so it must never be vetoed by the stream-key write — the phone's secure
 * store can refuse a write (its key can be invalidated when the lock screen changes), and the
 * old order (keys first, then plan, then apply) lost the whole save to that one rejection,
 * silently: the sheet sat there looking dead, and Go Live kept reopening it. The keys are
 * attempted second; a failure there comes back as a warning to show, not as a lost destination.
 * When both keys are empty and none are stored either (account mode: nothing to persist), the
 * secure-store write is skipped entirely — an empty write must not be able to block the save.
 * Throws only when the plan itself could not be saved. Kept out of plan.ts so that module
 * stays free of native storage imports.
 */
export async function saveLiveSetup(keys: StreamKeys, plan: LivePlan): Promise<LiveSetupSave> {
  await savePlan(plan);
  const stored = await loadStreamKeys().catch(() => ({ youtube: '', facebook: '' }));
  if (!keys.youtube.trim() && !keys.facebook.trim() && !stored.youtube.trim() && !stored.facebook.trim()) {
    return { keysWarning: null };
  }
  try {
    await saveStreamKeys(keys);
    return { keysWarning: null };
  } catch (e) {
    return {
      keysWarning: `The live destination was saved, but the stream keys could not be saved on this phone (${e instanceof Error ? e.message : 'storage error'}).`,
    };
  }
}
