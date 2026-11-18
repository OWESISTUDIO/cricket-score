import { describe, expect, it } from 'vitest';
import { dismissalText, economy } from '../src/engine/cardText';
import type { DismissalKind } from '../src/engine/types';

const name = (id?: string) => ({ B: 'Usman', F: 'Ali' })[id as 'B' | 'F'] ?? '?';
const out = (kind: DismissalKind, fielder?: string) => ({ kind, out: 'X', bowler: 'B', ...(fielder ? { fielder } : {}) });

describe('scorecard words', () => {
  it('writes every dismissal the way a scorecard does', () => {
    expect(dismissalText(out('bowled'), name)).toBe('b Usman');
    expect(dismissalText(out('caught', 'F'), name)).toBe('c Ali b Usman');
    expect(dismissalText(out('caught', 'B'), name)).toBe('c & b Usman');
    expect(dismissalText(out('caught'), name)).toBe('caught b Usman');
    expect(dismissalText(out('lbw'), name)).toBe('lbw b Usman');
    expect(dismissalText(out('stumped', 'F'), name)).toBe('st Ali b Usman');
    expect(dismissalText(out('hitwicket'), name)).toBe('hit wicket b Usman');
    expect(dismissalText(out('runout', 'F'), name)).toBe('run out (Ali)');
    expect(dismissalText(out('runout'), name)).toBe('run out');
    expect(dismissalText(out('retired'), name)).toBe('retired out');
    expect(dismissalText(out('obstructing'), name)).toBe('obstructing the field');
    expect(dismissalText(out('handled'), name)).toBe('handled the ball');
  });

  it('economy per over, a dash before any ball', () => {
    expect(economy(24, 18, 6)).toBe('8.0');
    expect(economy(7, 4, 6)).toBe('10.5');
    expect(economy(0, 0, 6)).toBe('—');
  });
});
