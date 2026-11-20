import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Squish } from './Motion';
import { Text } from './Text';
import { radius, space, useColors } from './tokens';

export type Tab = 'home' | 'matches' | 'tournaments' | 'players';

const TABS: Array<{ id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; on: keyof typeof Ionicons.glyphMap; href: string }> = [
  { id: 'home', label: 'Home', icon: 'home-outline', on: 'home', href: '/' },
  { id: 'matches', label: 'Matches', icon: 'baseball-outline', on: 'baseball', href: '/matches' },
  { id: 'tournaments', label: 'Tournaments', icon: 'trophy-outline', on: 'trophy', href: '/tournaments' },
  { id: 'players', label: 'Players', icon: 'people-outline', on: 'people', href: '/stats' },
];

/** Desktop and big tablets get a side rail; phones a floating bar at the bottom. */
export const WIDE = 900;
export function useWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}

const go = (href: string) => router.replace(href as never);

/** Floating navy bar at the bottom with a raised red-and-gold "new match" button in the middle. */
export function BottomNav({ active }: { active: Tab }) {
  const insets = useSafeAreaInsets();
  const items = [TABS[0], TABS[1], null, TABS[2], TABS[3]];
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: space(4), right: space(4), bottom: Math.max(insets.bottom, space(3)) + 4, alignItems: 'center' }}>
      <LinearGradient
        colors={['#1A2A55', '#0B1226']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: '100%',
          maxWidth: 520,
          borderRadius: radius.pill,
          padding: 6,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.1)',
          shadowColor: '#0B1226',
          shadowOpacity: 0.35,
          shadowRadius: 22,
          shadowOffset: { width: 0, height: 10 },
          elevation: 12,
        }}
      >
        {items.map((t) =>
          t ? (
            <Squish key={t.id} accessibilityRole="tab" accessibilityState={{ selected: t.id === active }} onPress={() => t.id !== active && go(t.href)} box={{ flex: 1 }} style={{ alignItems: 'center', paddingVertical: 8, borderRadius: radius.pill, backgroundColor: t.id === active ? 'rgba(229,56,59,0.95)' : 'transparent' }}>
              <Ionicons name={t.id === active ? t.on : t.icon} size={21} color={t.id === active ? '#FFF' : 'rgba(255,255,255,0.65)'} />
              <Text style={{ fontSize: 11, marginTop: 2, color: t.id === active ? '#FFF' : 'rgba(255,255,255,0.65)', fontWeight: t.id === active ? '800' : '600' }}>{t.label}</Text>
            </Squish>
          ) : (
            <Squish key="new" accessibilityRole="button" accessibilityLabel="New match" onPress={() => router.push('/new')} scaleTo={0.9} style={{ marginHorizontal: 6, marginTop: -26, padding: 3, borderRadius: 34, backgroundColor: '#FFC93C', shadowColor: '#FFC93C', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10 }}>
              <LinearGradient colors={['#EC2A45', '#B00D23']} style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="add" size={32} color="#FFF" />
              </LinearGradient>
            </Squish>
          ),
        )}
      </LinearGradient>
    </View>
  );
}

/** Desktop: a calm column on the left with the brand, the sections and the new-match button. */
export function SideRail({ active }: { active: Tab }) {
  const c = useColors();
  return (
    <View style={{ width: 232, paddingVertical: space(6), paddingHorizontal: space(4), gap: space(2), borderRightWidth: 1, borderRightColor: c.line }}>
      <Brand />
      <Pressable
        onPress={() => router.push('/new')}
        style={({ pressed }) => ({ marginTop: space(6), marginBottom: space(4), flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.primary, borderRadius: radius.pill, paddingVertical: 12, paddingHorizontal: 18, opacity: pressed ? 0.9 : 1 })}
      >
        <Ionicons name="add-circle" size={20} color={c.onPrimary} />
        <Text style={{ color: c.onPrimary, fontWeight: '700' }}>New match</Text>
      </Pressable>
      {TABS.map((t) => {
        const on = t.id === active;
        return (
          <Pressable
            key={t.id}
            onPress={() => !on && go(t.href)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: on ? c.primarySoft : 'transparent' }}
          >
            <Ionicons name={on ? t.on : t.icon} size={20} color={on ? c.primary : c.muted} />
            <Text style={{ color: on ? c.primary : c.text, fontWeight: on ? '700' : '500' }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The wordmark: a cricket ball and the name, in the brand green. */
export function Brand({ small }: { small?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: small ? 26 : 32, height: small ? 26 : 32, borderRadius: 16, backgroundColor: c.live, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="baseball" size={small ? 15 : 18} color="#FFFFFF" />
      </View>
      <Text style={{ color: c.text, fontWeight: '800', fontSize: small ? 15 : 17, letterSpacing: 0.3 }}>
        Cricket <Text style={{ color: c.primary, fontWeight: '800' }}>with Moosa</Text>
      </Text>
    </View>
  );
}
