import type { MatchEvent } from '@/engine/types';
import type { Command } from './protocol';

export interface ApplyDeps {
  /** Balls recorded so far on the owner's phone, or null when the match is gone. */
  count: () => number | null;
  record: (ev: MatchEvent) => Promise<string | null>;
  undo: () => Promise<void>;
  camera: (ask: 'request' | 'stop') => void;
}

export const STALE = 'The score changed just now. Check it and tap again.';

/**
 * What the owner's phone does with a helper's signed command. A ball or undo is taken only if the
 * helper saw the same score the owner has (`base`), so two phones tapping at once never stack
 * the same ball twice, and a repeated message is turned away.
 */
export async function applyCommand(c: Command, d: ApplyDeps): Promise<{ ok: boolean; why?: string }> {
  const count = d.count();
  if (count === null) return { ok: false, why: 'This match is no longer on the owner’s phone.' };
  switch (c.op) {
    case 'hello':
      return { ok: true };
    case 'ads':
      return { ok: false, why: 'Sponsor ads belong to the camera connection.' };
    case 'camera-catalog':
    case 'camera-control':
      return { ok: false, why: 'Camera controls need the camera connection.' };
    case 'cam':
      d.camera(c.cam);
      return { ok: true };
    case 'ball': {
      if (c.base !== count) return { ok: false, why: STALE };
      const problem = await d.record(c.ev);
      return problem ? { ok: false, why: problem } : { ok: true };
    }
    case 'undo': {
      if (c.base !== count) return { ok: false, why: STALE };
      if (count === 0) return { ok: false, why: 'There is no ball to undo.' };
      await d.undo();
      return { ok: true };
    }
  }
}
