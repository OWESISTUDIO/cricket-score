import { describe, expect, it } from 'vitest';
import { LivePublisher, newLiveCode, watchDirectory, type PublicCard } from '../src/live/sync';

/** Against the real public brokers: a card shows up in everyone's list, then leaves it. */
describe('public match list (real brokers)', () => {
  it('lists a published match and drops it when cleared', async () => {
    const code = `T${newLiveCode().slice(1)}`;
    const card: PublicCard = {
      v: 1,
      code,
      title: 'Test Lions vs Test Tigers',
      teams: [
        { name: 'Test Lions', short: 'TL', colour: '#D62828' },
        { name: 'Test Tigers', short: 'TT', colour: '#118AB2' },
      ],
      overs: 5,
      score: 'TL 12/1 (1.3)',
      updatedAt: Date.now(),
    };
    const pub = new LivePublisher(code);
    pub.card(card);
    let seen: PublicCard[] = [];
    const stop = watchDirectory((cards) => {
      seen = cards;
    });
    const until = async (ok: () => boolean, ms: number) => {
      const end = Date.now() + ms;
      while (!ok() && Date.now() < end) await new Promise((r) => setTimeout(r, 250));
      return ok();
    };
    expect(await until(() => seen.some((x) => x.code === code), 20_000)).toBe(true);
    pub.card(null);
    expect(await until(() => !seen.some((x) => x.code === code), 20_000)).toBe(true);
    stop();
    pub.close();
  }, 60_000);
});
