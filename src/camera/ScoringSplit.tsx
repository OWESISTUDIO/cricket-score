import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import type { MatchState } from '@/engine/types';
import { ScoringPanel, type ScoreActions } from '@/scoring/ScoringPanel';
import type { StoredMatch } from '@/store/matches';

const PANE_BG = '#0C1220';

/**
 * The full-screen scoring split (FAISAL, 2026-12-07): the live camera picture keeps the
 * left of the screen — the native view is only resized, never remounted, so the stream,
 * the recording and the second angle carry on untouched — and this pane takes the right
 * with SCORING ONLY. There is deliberately no scorecard in this pane (FAISAL's ruling):
 * the score is already on the broadcast bar over the live picture on the left. And the
 * pane NEVER scrolls (FAISAL's ruling): the pad is the app's own ScoringPanel in its
 * `split` mode — flexible rows that always fit the pane whole, no ball-speed section,
 * and the pickers/result float over the pad instead of pushing it down. Every rule and
 * flow (openers, new batter, next bowler, extras, wickets, undo, end of innings, the
 * result) behaves exactly as on the scoring screen; nothing is implemented twice.
 */
export function ScoringSplit({
  match,
  state,
  onClose,
  streaming,
  actions,
}: {
  match: StoredMatch;
  state: MatchState;
  onClose: () => void;
  streaming?: boolean;
  actions?: ScoreActions;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: PANE_BG }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 2 }}>
        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16, flex: 1 }}>Scoring</Text>
        {streaming ? <Text style={{ color: '#2EE07A', fontWeight: '800', fontSize: 12, marginRight: 10 }}>● LIVE</Text> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close scoring"
          hitSlop={6}
          onPress={onClose}
          style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)', opacity: pressed ? 0.7 : 1 })}
        >
          <Ionicons name="close" size={20} color="#FFF" />
        </Pressable>
      </View>
      <View style={{ flex: 1, padding: 10, paddingTop: 4 }}>
        <ScoringPanel match={match} state={state} compact split allowEndInnings {...(actions ? { actions } : {})} />
      </View>
    </View>
  );
}
