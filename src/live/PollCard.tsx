import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { Card } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';
import { PollResults } from './PollControls';
import type { PollSnapshot } from './sync';

/**
 * The viewer's poll card on the live screen. Before voting it is a question with
 * tappable options; after voting (or once the host ends the poll) it is the live
 * results — the same tallied numbers every viewer gets from the host's snapshot.
 * One vote per device per poll: once `myVote` is set the options stop being buttons.
 */
export function PollCard({
  poll,
  myVote,
  onVote,
}: {
  poll: PollSnapshot;
  /** The option this device voted for, or null when it has not voted on this poll. */
  myVote: number | null;
  onVote: (option: number) => void;
}) {
  const c = useColors();
  const open = poll.status === 'open';
  const showResults = !open || myVote !== null;
  return (
    <Card style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(3) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: c.primary, fontWeight: '800', fontSize: 11, letterSpacing: 1.4, flex: 1 }}>
          {open ? '● LIVE POLL' : 'POLL KHATAM'}
        </Text>
        {open && myVote !== null ? <Text style={{ color: c.muted, fontSize: 11, fontWeight: '700' }}>Aap ka vote lag gaya ✓</Text> : null}
      </View>
      <Text style={{ fontWeight: '800', fontSize: 19, lineHeight: 24 }} numberOfLines={3}>
        {poll.question}
      </Text>
      {showResults ? (
        <View style={{ gap: space(2) }}>
          <PollResults poll={poll} />
          {!open ? <Text style={{ color: c.muted, fontSize: 12 }}>Poll khatam ho gaya — ye final result hai.</Text> : null}
        </View>
      ) : (
        <View style={{ gap: space(2) }}>
          {poll.options.map((opt, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`Vote: ${opt}`}
              onPress={() => onVote(i)}
              style={({ pressed }) => ({
                borderWidth: 1,
                borderColor: c.line,
                borderRadius: radius.lg,
                paddingHorizontal: space(4),
                paddingVertical: space(3),
                backgroundColor: pressed ? c.primarySoft : c.surface2,
              })}
            >
              <Text style={{ fontWeight: '700', fontSize: 15 }} numberOfLines={2}>
                {opt}
              </Text>
            </Pressable>
          ))}
          <Text style={{ color: c.muted, fontSize: 12 }}>Apni team chunein — ek hi vote milega.</Text>
        </View>
      )}
    </Card>
  );
}
