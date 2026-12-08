import type { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { chipFor } from '@/design/scoreModel';
import { designById, readableOn } from '@/design/themes';
import { chase, oversText } from '@/engine/replay';
import { playerOfTheMatch } from '@/engine/potm';
import { tossText } from '@/engine/summary';
import { endOfOverData } from '@/engine/overSummary';
import { matchupInMatch, matchupLine } from '@/engine/history';
import type { MatchState } from '@/engine/types';
import { InningsCard } from '@/scoring/Scorecard';
import { ScoreImage } from '@/scoring/ShareImage';
import { Text } from '@/ui/Text';
import { TeamDot } from '@/ui/kit';

export type Graphic = 'toss' | 'teams' | 'card' | 'bowling' | 'batter' | 'bowler' | 'partnership' | 'stats' | 'target' | 'summary' | 'potm' | 'over' | 'form' | 'table';

/** The graphics that make sense right now: before the toss, while batting, in a chase, at the end. */
export function graphicsFor(state: MatchState): { id: Graphic; label: string; icon: keyof typeof Ionicons.glyphMap }[] {
  const inn = state.current;
  const started = inn.order.length > 0;
  const firstBall = state.innings.length === 1 && !started;
  if (state.result) {
    return [
      { id: 'summary', label: 'Match result', icon: 'trophy' },
      { id: 'potm', label: 'Player of the match', icon: 'star' },
      { id: 'card', label: 'Last innings scorecard', icon: 'list' },
    ];
  }
  if (firstBall) {
    return [
      ...(tossText(state.setup) ? [{ id: 'toss' as const, label: 'Toss', icon: 'disc' as const }] : []),
      { id: 'teams', label: 'Teams', icon: 'people' },
    ];
  }
  if (!started) {
    // Innings break: the first innings done, the chase not begun.
    return [
      { id: 'summary', label: 'Innings summary', icon: 'reader' },
      { id: 'target', label: 'Target', icon: 'flag' },
      { id: 'teams', label: 'Teams', icon: 'people' },
    ];
  }
  return [
    ...(inn.striker ? [{ id: 'batter' as const, label: 'Batter on strike', icon: 'person' as const }] : []),
    ...(inn.striker ? [{ id: 'form' as const, label: 'Batter form — last 5 innings', icon: 'trending-up' as const }] : []),
    ...(inn.bowler ? [{ id: 'bowler' as const, label: 'Bowler', icon: 'baseball' as const }] : []),
    { id: 'partnership', label: 'Partnership', icon: 'git-merge' },
    ...(state.target ? [{ id: 'target' as const, label: 'Target and rate needed', icon: 'flag' as const }] : [{ id: 'stats' as const, label: 'Run rate', icon: 'stats-chart' as const }]),
    { id: 'card', label: 'Batting scorecard', icon: 'list' },
    { id: 'bowling', label: 'Bowling figures', icon: 'podium' },
  ];
}

/** A broadcast lower-third card: dark glass, the team colour on top, a gold kicker. */
function Panel({ colour, kicker, title, children, width = 620 }: { colour: string; kicker: string; title: string; children?: ReactNode; width?: number }) {
  return (
    <View style={{ width, backgroundColor: 'rgba(11,18,38,0.95)', borderRadius: 20, overflow: 'hidden', borderTopWidth: 6, borderTopColor: colour }}>
      <View style={{ paddingHorizontal: 22, paddingTop: 14, paddingBottom: 6 }}>
        <Text style={{ color: '#FFC93C', fontWeight: '800', fontSize: 14, letterSpacing: 2 }}>{kicker}</Text>
        <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 30 }} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {children ? <View style={{ paddingHorizontal: 22, paddingBottom: 18, paddingTop: 6, gap: 10 }}>{children}</View> : null}
    </View>
  );
}

/**
 * The PSL-style player lower-third (FAISAL, 2026-12-07: the old dark panels were
 * "murda kaala" — dead black): a bright name strip in the player's own team colour
 * over a clean white body, the figures as pale chips with dark ink. Family
 * resemblance to the PSL bar: colour on top, light below, nothing black.
 */
function PlayerPanel({ colour, kicker, title, children, width = 620 }: { colour: string; kicker: string; title: string; children?: ReactNode; width?: number }) {
  const ink = readableOn(colour);
  return (
    <View style={{ width, backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
      <View style={{ backgroundColor: colour, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 9 }}>
        <Text style={{ color: ink, opacity: 0.85, fontWeight: '800', fontSize: 12, letterSpacing: 2 }}>{kicker}</Text>
        <Text style={{ color: ink, fontWeight: '900', fontSize: 30 }} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {children ? <View style={{ paddingHorizontal: 20, paddingBottom: 14, paddingTop: 10, gap: 10 }}>{children}</View> : null}
    </View>
  );
}

/** The figures on the player panel's white body: pale chips, navy values. */
function PlayerFigures({ items }: { items: [string, string][] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {items.map(([k, v]) => (
        <View key={k} style={{ flex: 1, backgroundColor: '#EDF1F6', borderRadius: 10, paddingVertical: 8, alignItems: 'center' }}>
          <Text style={{ color: '#101B3A', fontWeight: '900', fontSize: 26 }}>{v}</Text>
          <Text style={{ color: '#66758B', fontWeight: '800', fontSize: 11, letterSpacing: 1.5 }}>{k}</Text>
        </View>
      ))}
    </View>
  );
}

function Figures({ items }: { items: [string, string][] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {items.map(([k, v]) => (
        <View key={k} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, paddingVertical: 10, alignItems: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 28 }}>{v}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.65)', fontWeight: '700', fontSize: 12, letterSpacing: 1.5 }}>{k}</Text>
        </View>
      ))}
    </View>
  );
}

export function GraphicView({ state, graphic, colours, designId, animateScorecard = true, form = null, table = null }: { state: MatchState; graphic: Graphic; colours: [string, string]; designId: string; animateScorecard?: boolean; form?: { name: string; innings: { runs: number; balls: number; out: boolean }[] } | null; table?: { name: string; rows: { name: string; played: number; won: number; lost: number; points: number; nrr: number }[] } | null }) {
  const inn = state.current;
  const bpo = state.setup.rules.ballsPerOver;
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const name = (id?: string | null) => (names.get(id ?? '') ?? '').toUpperCase();
  const bat = colours[inn.batting];
  const bowlSide = inn.batting === 0 ? 1 : 0;

  if (graphic === 'table') {
    // The tournament points table (item 42), computed by CameraStudio from the
    // tournament's linked matches and passed in — this view only paints.
    // White-dominant like the current graphics family; the leader's row is
    // tinted gold. With no table data there is nothing honest to show.
    if (!table || !table.rows.length) {
      return (
        <View style={{ width: 560, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 22 }}>
          <Text style={{ color: '#101B3A', fontWeight: '900', fontSize: 18 }}>POINTS TABLE</Text>
          <Text style={{ color: '#5A6478', fontWeight: '700', fontSize: 14, marginTop: 6 }}>No table yet for this tournament</Text>
        </View>
      );
    }
    return (
      <View style={{ width: 560, backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden' }}>
        <View style={{ backgroundColor: '#101B3A', paddingHorizontal: 22, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 16, letterSpacing: 2 }}>POINTS TABLE</Text>
          <Text style={{ color: '#FFC93C', fontWeight: '900', fontSize: 13 }} numberOfLines={1}>
            {table.name.toUpperCase()}
          </Text>
        </View>
        <View style={{ paddingHorizontal: 22, paddingVertical: 8 }}>
          <View style={{ flexDirection: 'row', paddingVertical: 5 }}>
            <Text style={{ flex: 1, color: '#5A6478', fontWeight: '800', fontSize: 12 }}>TEAM</Text>
            {['P', 'W', 'L', 'PTS', 'NRR'].map((h) => (
              <Text key={h} style={{ width: h === 'NRR' ? 58 : 36, textAlign: 'right', color: '#5A6478', fontWeight: '800', fontSize: 12 }}>
                {h}
              </Text>
            ))}
          </View>
          {table.rows.map((r, i) => (
            <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: 8, backgroundColor: i === 0 ? '#FFF3D6' : 'transparent', borderTopWidth: i === 0 ? 0 : 1, borderTopColor: '#EEF1F6' }}>
              <Text style={{ flex: 1, color: '#101B3A', fontWeight: i === 0 ? '900' : '700', fontSize: 15 }} numberOfLines={1}>
                {String(i + 1)}. {r.name}
              </Text>
              <Text style={{ width: 36, textAlign: 'right', color: '#101B3A', fontWeight: '700', fontSize: 14 }}>{String(r.played)}</Text>
              <Text style={{ width: 36, textAlign: 'right', color: '#101B3A', fontWeight: '700', fontSize: 14 }}>{String(r.won)}</Text>
              <Text style={{ width: 36, textAlign: 'right', color: '#101B3A', fontWeight: '700', fontSize: 14 }}>{String(r.lost)}</Text>
              <Text style={{ width: 36, textAlign: 'right', color: '#101B3A', fontWeight: '900', fontSize: 14 }}>{String(r.points)}</Text>
              <Text style={{ width: 58, textAlign: 'right', color: '#101B3A', fontWeight: '700', fontSize: 14 }}>{`${r.nrr >= 0 ? '+' : ''}${r.nrr.toFixed(2)}`}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }
  if (graphic === 'form') {
    // The striker's last five innings (item 28), computed by CameraStudio from
    // the phone's stored matches and passed in — this view only paints. With
    // no history the card falls back to his name and this innings so far: it
    // never shows invented numbers.
    const strikerCard = inn.batters.find((b) => b.player === inn.striker);
    return (
      <View style={{ width: 640, backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden' }}>
        <View style={{ backgroundColor: bat, paddingHorizontal: 22, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 17, letterSpacing: 2 }}>BATTER FORM</Text>
          <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 15 }}>LAST 5 INNINGS</Text>
        </View>
        <View style={{ paddingHorizontal: 22, paddingVertical: 12 }}>
          <Text style={{ color: '#101B3A', fontWeight: '900', fontSize: 22 }} numberOfLines={1}>
            {(form?.name ?? name(inn.striker)).toUpperCase()}
          </Text>
          {form && form.innings.length ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              {form.innings.map((f, i) => (
                <View key={i} style={{ minWidth: 64, alignItems: 'center', backgroundColor: '#EEF1F6', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 6 }}>
                  <Text style={{ color: '#101B3A', fontWeight: '900', fontSize: 20 }}>
                    {String(f.runs)}
                    {f.out ? '' : '*'}
                  </Text>
                  <Text style={{ color: '#5A6478', fontWeight: '700', fontSize: 11 }}>{String(f.balls)} BALLS</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ color: '#5A6478', fontWeight: '700', fontSize: 15, marginTop: 6 }}>
              {strikerCard ? `This innings: ${String(strikerCard.runs)} (${String(strikerCard.balls)}) — no earlier innings on this phone` : 'No earlier innings on this phone'}
            </Text>
          )}
        </View>
        <View style={{ backgroundColor: '#101B3A', paddingHorizontal: 22, paddingVertical: 8 }}>
          <Text style={{ color: '#FFC93C', fontWeight: '900', fontSize: 14, letterSpacing: 1 }} numberOfLines={1}>
            {state.setup.teams[inn.batting].name.toUpperCase()} · {String(inn.runs)}/{String(inn.wickets)} · {oversText(inn.legalBalls, bpo)} OV
          </Text>
        </View>
      </View>
    );
  }
  if (graphic === 'summary') return <ScoreImage state={state} colours={colours} />;
  if (graphic === 'card' || graphic === 'bowling') {
    const played = state.innings.filter((i) => i.order.length > 0);
    const show = inn.order.length > 0 ? inn : (played[played.length - 1] ?? inn);
    return (
      <View style={{ width: 480, backgroundColor: '#F7F5EF', borderRadius: 18, padding: 10, paddingBottom: 0 }}>
        <InningsCard state={state} inn={show} colour={graphic === 'bowling' ? colours[show.batting === 0 ? 1 : 0] : colours[show.batting]} colours={colours} part={graphic === 'bowling' ? 'bowling' : 'batting'} animate={animateScorecard} />
      </View>
    );
  }
  if (graphic === 'toss') {
    return <Panel colour={colours[state.setup.toss?.winner ?? 0]} kicker="THE TOSS" title={tossText(state.setup) ?? ''} />;
  }
  if (graphic === 'teams') {
    return (
      <View style={{ flexDirection: 'row', gap: 14 }}>
        {([0, 1] as const).map((t) => (
          <Panel key={t} colour={colours[t]} kicker="PLAYING XI" title={state.setup.teams[t].name.toUpperCase()} width={360}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TeamDot name={state.setup.teams[t].name} colour={colours[t]} size={44} logoUrl={state.setup.teams[t].logoUrl} />
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontWeight: '700', fontSize: 14 }}>{String(state.setup.teams[t].players.length)} players</Text>
            </View>
            {state.setup.teams[t].players.map((p, i) => (
              <Text key={p.id} style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }} numberOfLines={1}>
                <Text style={{ color: 'rgba(255,255,255,0.5)' }}>{String(i + 1).padStart(2, ' ')} </Text>
                {p.name.toUpperCase()}
              </Text>
            ))}
          </Panel>
        ))}
      </View>
    );
  }
  if (graphic === 'batter') {
    const b = inn.batters.find((x) => x.player === inn.striker);
    const sr = b && b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0';
    // The matchup this innings (item 37): the striker's record against the
    // current bowler in THIS match, when they have met — the graphics carry
    // the same data the scoring screen shows from all stored matches.
    const mu = inn.striker && inn.bowler ? matchupInMatch(state, inn.striker, inn.bowler) : null;
    return (
      <PlayerPanel colour={bat} kicker={`${state.setup.teams[inn.batting].short.toUpperCase()} · ON STRIKE`} title={name(inn.striker)}>
        <PlayerFigures
          items={[
            ['RUNS', String(b?.runs ?? 0)],
            ['BALLS', String(b?.balls ?? 0)],
            ['4s', String(b?.fours ?? 0)],
            ['6s', String(b?.sixes ?? 0)],
            ['SR', sr],
          ]}
        />
        {mu ? (
          <Text style={{ color: '#66758B', fontWeight: '700', fontSize: 13 }}>
            {`v ${name(inn.bowler)} · ${matchupLine(mu)} (this match)`}
          </Text>
        ) : null}
      </PlayerPanel>
    );
  }
  if (graphic === 'bowler') {
    const w = inn.bowlers.find((x) => x.player === inn.bowler);
    const pal = designById(designId).palette;
    const chips = inn.thisOver.map((m) => chipFor(m, pal));
    const muB = inn.striker && inn.bowler ? matchupInMatch(state, inn.striker, inn.bowler) : null;
    return (
      <PlayerPanel colour={colours[bowlSide]} kicker={`${state.setup.teams[bowlSide].short.toUpperCase()} · BOWLING`} title={name(inn.bowler)}>
        <PlayerFigures
          items={[
            ['OVERS', oversText(w?.balls ?? 0, bpo)],
            ['MAIDENS', String(w?.maidens ?? 0)],
            ['RUNS', String(w?.runs ?? 0)],
            ['WICKETS', String(w?.wickets ?? 0)],
            ['ECON', w && w.balls ? ((w.runs * bpo) / w.balls).toFixed(1) : '0.0'],
          ]}
        />
        {muB ? (
          <Text style={{ color: '#66758B', fontWeight: '700', fontSize: 13 }}>
            {`v ${name(inn.striker)} · ${matchupLine(muB)} (this match)`}
          </Text>
        ) : null}
        {chips.length ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text style={{ color: '#66758B', fontWeight: '800', fontSize: 12, letterSpacing: 1.5 }}>THIS OVER</Text>
            {chips.map((ch, i) => (
              <View key={i} style={{ minWidth: 34, height: 34, paddingHorizontal: 6, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: ch.bg === 'transparent' ? '#EDF1F6' : ch.bg, borderWidth: ch.border ? 1.5 : 0, borderColor: ch.border ?? 'transparent' }}>
                <Text style={{ color: ch.bg === 'transparent' ? '#101B3A' : ch.fg, fontWeight: '900', fontSize: 15 }}>{ch.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </PlayerPanel>
    );
  }
  if (graphic === 'partnership') {
    const last = inn.fallOfWickets[inn.fallOfWickets.length - 1];
    const runs = inn.runs - (last?.runs ?? 0);
    const balls = inn.legalBalls - (last?.balls ?? 0);
    const pair = [inn.striker, inn.nonStriker].map((id) => inn.batters.find((x) => x.player === id)).filter(Boolean);
    return (
      <Panel colour={bat} kicker={`PARTNERSHIP · ${String(inn.wickets + 1)}${['ST', 'ND', 'RD'][inn.wickets] ?? 'TH'} WICKET`} title={`${String(runs)} RUNS · ${String(balls)} BALLS`}>
        <Figures items={pair.map((b) => [name(b?.player), `${String(b?.runs ?? 0)} (${String(b?.balls ?? 0)})`] as [string, string])} />
      </Panel>
    );
  }
  if (graphic === 'target') {
    const ch = chase(state);
    const target = state.target ?? inn.runs + 1;
    return (
      <Panel colour={bat} kicker={`${state.setup.teams[inn.batting].name.toUpperCase()} NEED`} title={ch ? `${String(ch.runs)} RUNS FROM ${String(ch.balls)} BALLS` : `TARGET ${String(target)}`}>
        <Figures
          items={[
            ['TARGET', String(target)],
            ['SCORE', `${String(inn.runs)}/${String(inn.wickets)}`],
            ['CRR', inn.legalBalls ? ((inn.runs * bpo) / inn.legalBalls).toFixed(2) : '0.00'],
            ['RRR', ch ? ch.rate.toFixed(2) : '-'],
          ]}
        />
      </Panel>
    );
  }
  if (graphic === 'potm') {
    const p = playerOfTheMatch(state, 1)[0];
    return (
      <Panel colour={p ? colours[p.team] : '#FFC93C'} kicker="PLAYER OF THE MATCH" title={p ? p.name.toUpperCase() : '—'}>
        {p ? <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 22 }}>{p.reason}</Text> : null}
      </Panel>
    );
  }
  if (graphic === 'over') {
    // PSL-style: a bright white strip, the batting side's colour as the band,
    // the over's story in one line and the situation under it.
    const d = endOfOverData(state);
    if (!d) return <Panel colour={bat} kicker="END OF OVER" title={state.setup.teams[inn.batting].short.toUpperCase()} />;
    return (
      <View style={{ width: 640, backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden' }}>
        <View style={{ backgroundColor: bat, paddingHorizontal: 22, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 17, letterSpacing: 2 }}>END OF OVER {String(d.overNumber)}</Text>
          <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 17 }}>
            {String(d.runs)} RUNS{d.wickets ? ` · ${String(d.wickets)} WKT${d.wickets > 1 ? 'S' : ''}` : ''}
          </Text>
        </View>
        <View style={{ paddingHorizontal: 22, paddingVertical: 12, gap: 5 }}>
          {d.batsmen.map((b) => (
            <Text key={b} style={{ color: '#101B3A', fontWeight: '800', fontSize: 19 }} numberOfLines={1}>
              {b}
            </Text>
          ))}
          <Text style={{ color: '#5A6478', fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
            {d.bowlerName} — this over {d.bowlerOver}
          </Text>
        </View>
        <View style={{ backgroundColor: '#101B3A', paddingHorizontal: 22, paddingVertical: 8 }}>
          <Text style={{ color: '#FFC93C', fontWeight: '900', fontSize: 16, letterSpacing: 1 }} numberOfLines={1}>
            {d.situation}
          </Text>
        </View>
      </View>
    );
  }
  // Run rate: the strip's facts as big figures.
  const crr = inn.legalBalls ? ((inn.runs * bpo) / inn.legalBalls).toFixed(2) : '0.00';
  const projected = inn.legalBalls ? Math.round((inn.runs / inn.legalBalls) * state.setup.overs * bpo) : 0;
  return (
    <Panel colour={bat} kicker={state.setup.teams[inn.batting].name.toUpperCase()} title={`${String(inn.runs)}/${String(inn.wickets)} · ${oversText(inn.legalBalls, bpo)} OV`}>
      <Figures
        items={[
          ['RUN RATE', crr],
          ['PROJECTED', String(projected)],
          ['EXTRAS', String(inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye)],
        ]}
      />
    </Panel>
  );
}
