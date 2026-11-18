/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scoreModel } from '../src/design/scoreModel';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

/**
 * The camera's Kotlin painter reads the score model by field name and cannot be compiled here.
 * This guards the contract: every name the painter reads must exist in the model the app sends,
 * so renaming a field in TypeScript cannot silently blank the stream's scoreboard.
 */
const painter = readFileSync(
  join(__dirname, '../modules/live-studio/android/src/main/java/expo/modules/livestudio/ScorePainter.kt'),
  'utf8',
);
const read = new Set([...painter.matchAll(/opt(?:String|Int|Double|Boolean|JSONObject|JSONArray)\("([a-zA-Z]+)"/g)].map((m) => m[1]));

const team = (p: string) => ({ name: `Team ${p}`, short: p, players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p}${String(i + 1)}` })) });
const setup: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 5, battingFirst: 0, rules: DEFAULT_RULES };

function keysOf(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const v of value) keysOf(v, into);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) {
    into.add(k);
    keysOf(v, into);
  }
  return into;
}

describe('stream overlay contract', () => {
  it('every field the Kotlin painter reads is in the score model', () => {
    const events: MatchEvent[] = [{ type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' }, { type: 'ball', runs: 4, boundary: true }];
    const done: MatchEvent[] = [];
    for (const e of events) {
      expect(problemWith(replay(setup, done), e)).toBeNull();
      done.push(e);
    }
    const model = JSON.parse(JSON.stringify(scoreModel(replay(setup, done), 'classic', ['#D62828', '#118AB2']))) as unknown;
    const have = keysOf(model);
    expect(read.size).toBeGreaterThan(10);
    expect([...read].filter((k) => !have.has(k))).toEqual([]);
  });
});
