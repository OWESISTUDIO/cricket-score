import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { Screen } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * The viewer's home (phase 8): deliberately tiny — Watch, My Team, and a
 * settings corner for the role switch. No create buttons, no scoring, no
 * Pro screens: the viewer role is read-only by design.
 */
export function ViewerHome() {
  const c = useColors();
  const big = (icon: keyof typeof Ionicons.glyphMap, colour: string, title: string, sub: string, go: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={go}
      style={({ pressed }) => ({
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: radius.lg,
        padding: space(5),
        gap: space(2),
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colour, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={26} color="#FFF" />
      </View>
      <Text style={{ color: c.text, fontSize: 21, fontWeight: '900' }}>{title}</Text>
      <Text style={{ color: c.muted, fontSize: 14.5 }}>{sub}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space(5), marginBottom: space(2) }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.4 }}>Cricket with Moosa</Text>
          <Text style={{ color: c.muted, fontSize: 14 }}>Just Watching</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          hitSlop={10}
          onPress={() => router.push('/settings' as never)}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="settings-outline" size={24} color={c.text} />
        </Pressable>
      </View>
      <View style={{ gap: space(4), marginTop: space(4) }}>
        {big('play-circle', '#D62828', 'Watch', 'Live matches happening now', () => router.push('/viewer' as never))}
        {big('people', '#101B3A', 'My Team', 'Follow your team: its record, fixtures, results — and your own stats', () => router.push('/viewer/team' as never))}
        {big('trophy', '#B8860B', 'Tournaments', 'Public tournaments, their tables and live matches', () => router.push('/directory' as never))}
      </View>
    </Screen>
  );
}
