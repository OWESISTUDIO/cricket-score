import type { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { chipFor } from '@/design/scoreModel';
import { designById } from '@/design/themes';
import { chase, oversText } from '@/engine/replay';
import { playerOfTheMatch } from '@/engine/potm';
import { tossText } from '@/engine/summary';
import type { MatchState } from '@/engine/types';
import { InningsCard } from '@/scoring/Scorecard';
import { ScoreImage } from '@/scoring/ShareImage';
import { Text } from '@/ui/Text';
import { TeamDot } from '@/ui/kit';

export type Graphic = 'toss' | 'teams' | 'card' | 'bowling' | 'batter' | 'bowler' | 'partnership' | 'stats' | 'target' | 'summary' | 'potm';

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

export function GraphicView({ state, graphic, colours, designId, animateScorecard = true }: { state: MatchState; graphic: Graphic; colours: [string, string]; designId: string; animateScorecard?: boolean }) {
  const inn = state.current;
  const bpo = state.setup.rules.ballsPerOver;
  const names = new Map(state.setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const name = (id?: string | null) => (names.get(id ?? '') ?? '').toUpperCase();
  const bat = colours[inn.batting];
  const bowlSide = inn.batting === 0 ? 1 : 0;

  if (graphic === 'summary') return <ScoreImage state={state} colours={colours} />;
  if (graphic === 'card' || graphic === 'bowling') {
    const played = state.innings.filter((i) => i.order.length > 0);
    const show = inn.order.length > 0 ? inn : (played[played.length - 1] ?? inn);
    return (
      <View style={{ width: 420, backgroundColor: '#F7F5EF', borderRadius: 18, padding: 10, paddingBottom: 0 }}>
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
    return (
      <Panel colour={bat} kicker={`${state.setup.teams[inn.batting].short.toUpperCase()} · ON STRIKE`} title={name(inn.striker)}>
        <Figures
          items={[
            ['RUNS', String(b?.runs ?? 0)],
            ['BALLS', String(b?.balls ?? 0)],
            ['4s', String(b?.fours ?? 0)],
            ['6s', String(b?.sixes ?? 0)],
            ['SR', sr],
          ]}
        />
      </Panel>
    );
  }
  if (graphic === 'bowler') {
    const w = inn.bowlers.find((x) => x.player === inn.bowler);
    const pal = designById(designId).palette;
    const chips = inn.thisOver.map((m) => chipFor(m, pal));
    return (
      <Panel colour={colours[bowlSide]} kicker={`${state.setup.teams[bowlSide].short.toUpperCase()} · BOWLING`} title={name(inn.bowler)}>
        <Figures
          items={[
            ['OVERS', oversText(w?.balls ?? 0, bpo)],
            ['MAIDENS', String(w?.maidens ?? 0)],
            ['RUNS', String(w?.runs ?? 0)],
            ['WICKETS', String(w?.wickets ?? 0)],
            ['ECON', w && w.balls ? ((w.runs * bpo) / w.balls).toFixed(1) : '0.0'],
          ]}
        />
        {chips.length ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontWeight: '800', fontSize: 12, letterSpacing: 1.5 }}>THIS OVER</Text>
            {chips.map((ch, i) => (
              <View key={i} style={{ minWidth: 34, height: 34, paddingHorizontal: 6, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: ch.bg, borderWidth: ch.border ? 1.5 : 0, borderColor: ch.border ?? 'transparent' }}>
                <Text style={{ color: ch.fg, fontWeight: '900', fontSize: 15 }}>{ch.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Panel>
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
