import { describe, expect, it } from 'vitest';

import { hasFirstBall, preStartDetails, scheduleDayLabel, scheduledTimeText } from '../src/live/preStart';
import type { LiveSnapshot } from '../src/live/sync';
import type { MatchEvent } from '../src/engine/types';

const openers: MatchEvent = { type: 'openers', striker: 'p1', nonStriker: 'p2', bowler: 'p3' };
const ball: MatchEvent = { type: 'ball', runs: 1 };

const snap = (more: Partial<LiveSnapshot> = {}): LiveSnapshot => ({
  v: 1,
  setup: {
    id: 'm1',
    title: '  Sunday Friendly Final  ',
    teams: [
      { name: 'Royal XI', short: 'RYL', players: [{ id: 'p1', name: 'Ali' }, { id: 'p2', name: 'Moosa' }] },
      { name: 'Kings CC', short: 'KNG', players: [{ id: 'p3', name: 'Ahmed' }, { id: 'p4', name: 'Bilal' }] },
    ],
    overs: 20,
    battingFirst: 0,
    rules: { ballsPerOver: 6, wideRuns: 1, noBallRuns: 1, freeHit: true, lastManStands: false },
  },
  events: [],
  designId: 'broadcast',
  teamColours: ['#111111', '#222222'],
  updatedAt: 1700000000000,
  ...more,
});

/** Local midnight of a December 2026 day, the way the store keeps scheduledDay. */
const day = (d: number) => new Date(2026, 11, d).getTime();
const NOW = new Date(2026, 11, 7, 12, 0).getTime(); // Mon 7 Dec 2026, midday

describe('hasFirstBall — the panel retires on the first ball, nothing earlier', () => {
  it('no events, or only set-up events, means not started', () => {
    expect(hasFirstBall([])).toBe(false);
    expect(hasFirstBall([openers])).toBe(false);
    expect(hasFirstBall([openers, { type: 'bowler', player: 'p4' }, { type: 'swap' }])).toBe(false);
  });

  it('a single ball starts the match', () => {
    expect(hasFirstBall([ball])).toBe(true);
    expect(hasFirstBall([openers, ball])).toBe(true);
  });
});

describe('scheduleDayLabel — Aaj, Kal, or the weekday and date', () => {
  it('today is Aaj and tomorrow is Kal', () => {
    expect(scheduleDayLabel(day(7), NOW)).toBe('Aaj');
    expect(scheduleDayLabel(day(8), NOW)).toBe('Kal');
  });

  it('any other day is its weekday and date', () => {
    const label = scheduleDayLabel(day(20), NOW); // Sun 20 Dec 2026
    expect(label).not.toBe('Aaj');
    expect(label).not.toBe('Kal');
    expect(label).toContain('Dec');
    expect(label).toContain('20');
    expect(label).toContain('2026');
  });

  it('a day already past is not called Aaj or Kal', () => {
    const label = scheduleDayLabel(day(6), NOW);
    expect(label).not.toBe('Aaj');
    expect(label).not.toBe('Kal');
    expect(label).toContain('Dec');
  });
});

describe('scheduledTimeText', () => {
  it('formats the stored 24h time for display', () => {
    expect(scheduledTimeText('17:30')).toBe('5:30 PM');
    expect(scheduledTimeText('09:05')).toBe('9:05 AM');
    expect(scheduledTimeText('00:00')).toBe('12:00 AM');
    expect(scheduledTimeText('12:00')).toBe('12:00 PM');
  });
});

describe('preStartDetails — the panel’s contents, or nothing once started', () => {
  it('a scheduled match shows its day, time and venue', () => {
    const d = preStartDetails(snap({ events: [openers], scheduledDay: day(8), scheduledTime: '17:30', venue: 'National Cricket Ground' }), NOW);
    expect(d).not.toBeNull();
    expect(d?.title).toBe('Sunday Friendly Final');
    expect(d?.dayLabel).toBe('Kal');
    expect(d?.timeText).toBe('5:30 PM');
    expect(d?.venue).toBe('National Cricket Ground');
  });

  it('an unscheduled match (an old snapshot carries no fields) shows no invented details', () => {
    const d = preStartDetails(snap(), NOW);
    expect(d).not.toBeNull();
    expect(d?.dayLabel).toBeNull();
    expect(d?.timeText).toBeNull();
    expect(d?.venue).toBeNull();
  });

  it('once a ball exists there is no panel, schedule or not', () => {
    expect(preStartDetails(snap({ events: [openers, ball], scheduledDay: day(8), scheduledTime: '17:30', venue: 'National Cricket Ground' }), NOW)).toBeNull();
    expect(preStartDetails(snap({ events: [ball] }), NOW)).toBeNull();
  });

  it('dayText pairs Aaj/Kal with the full date, and stands alone for other days', () => {
    // The date's word order follows the device locale; the parts are what matter.
    const kal = preStartDetails(snap({ scheduledDay: day(8) }), NOW)?.dayText ?? '';
    expect(kal.startsWith('Kal · ')).toBe(true);
    for (const part of ['Tue', '8', 'Dec', '2026']) expect(kal).toContain(part);
    const aaj = preStartDetails(snap({ scheduledDay: day(7) }), NOW)?.dayText ?? '';
    expect(aaj.startsWith('Aaj · ')).toBe(true);
    const later = preStartDetails(snap({ scheduledDay: day(20) }), NOW)?.dayText ?? '';
    expect(later.startsWith('Kal')).toBe(false);
    for (const part of ['Sun', '20', 'Dec', '2026']) expect(later).toContain(part);
    expect(preStartDetails(snap(), NOW)?.dayText).toBeNull();
  });

  it('formatText uses the wizard format names, as on the poster', () => {
    expect(preStartDetails(snap(), NOW)?.formatText).toBe('T20 · 20 overs');
    const t10 = snap();
    t10.setup.overs = 10;
    expect(preStartDetails(t10, NOW)?.formatText).toBe('T10 · 10 overs');
  });
});
