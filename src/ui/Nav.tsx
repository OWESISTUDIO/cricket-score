import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Squish } from './Motion';
import { Text } from './Text';
import { radius, space, useColors } from './tokens';

export type Tab = 'home' | 'matches' | 'tournaments' | 'players' | 'settings';

const TABS: { id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; on: keyof typeof Ionicons.glyphMap; href: string }[] = [
  { id: 'home', label: 'Home', icon: 'home-outline', on: 'home', href: '/' },
  { id: 'matches', label: 'Matches', icon: 'baseball-outline', on: 'baseball', href: '/matches' },
  { id: 'tournaments', label: 'Tournaments', icon: 'trophy-outline', on: 'trophy', href: '/tournaments' },
];

/** Desktop and big tablets get a side rail; phones a floating bar at the bottom. */
export const WIDE = 900;
export function useWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}

const go = (href: string) => router.replace(href as never);
const SETTINGS = { id: 'settings' as Tab, label: 'Settings', icon: 'settings-outline' as const, on: 'settings' as const, href: '/settings' };

/** Floating white bar: two places either side of a raised red "new match" button. */
export function BottomNav({ active }: { active: Tab }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const left = TABS.slice(0, 2);
  const right = [TABS[2], SETTINGS];
  const item = (t: (typeof TABS)[number]) => {
    const on = t.id === active;
    return (
      <Squish accessibilityLabel={t.label} key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => !on && (t.id === 'settings' ? router.push(t.href as never) : go(t.href))} box={{ flex: 1 }} style={{ alignItems: 'center', paddingVertical: 8 }}>
        <View style={{ width: 40, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primarySoft : 'transparent' }}>
          <Ionicons name={on ? t.on : t.icon} size={20} color={on ? c.primary : c.muted} />
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 10, marginTop: 3, color: on ? c.primary : c.muted, fontWeight: on ? '800' : '600' }}>
          {t.label}
        </Text>
      </Squish>
    );
  };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: space(4), right: space(4), bottom: Math.max(insets.bottom, space(3)) + 4, alignItems: 'center' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: '100%',
          maxWidth: 520,
          backgroundColor: c.surface,
          borderRadius: 26,
          paddingHorizontal: 4,
          paddingVertical: 2,
          borderWidth: 1,
          borderColor: c.line,
          shadowColor: '#1B1B1F',
          shadowOpacity: 0.14,
          shadowRadius: 22,
          shadowOffset: { width: 0, height: 10 },
          elevation: 12,
        }}
      >
        {left.map(item)}
        <Squish accessibilityRole="button" accessibilityLabel="New match" onPress={() => router.push('/new')} scaleTo={0.9} box={{ marginHorizontal: 6 }} style={{ marginTop: -18, padding: 3, borderRadius: 34, backgroundColor: c.surface, shadowColor: '#C8102E', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10 }}>
          <LinearGradient colors={['#EC2A45', '#B00D23']} style={{ width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={28} color="#FFF" />
          </LinearGradient>
        </Squish>
        {right.map(item)}
      </View>
    </View>
  );
}

/** Desktop: a calm column on the left with the brand, the sections and the new-match button. */
export function SideRail({ active }: { active: Tab }) {
  const c = useColors();
  return (
    <View style={{ width: 232, paddingVertical: space(6), paddingHorizontal: space(4), gap: space(2), borderRightWidth: 1, borderRightColor: c.line }}>
      <Brand />
      <Pressable accessibilityRole="button" accessibilityLabel="New match"
        onPress={() => router.push('/new')}
        style={({ pressed }) => ({ marginTop: space(6), marginBottom: space(4), flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.primary, borderRadius: radius.pill, paddingVertical: 12, paddingHorizontal: 18, opacity: pressed ? 0.9 : 1 })}
      >
        <Ionicons name="add-circle" size={20} color={c.onPrimary} />
        <Text style={{ color: c.onPrimary, fontWeight: '700' }}>New match</Text>
      </Pressable>
      {TABS.map((t) => {
        const on = t.id === active;
        return (
          <Pressable accessibilityRole="button" accessibilityLabel={t.label}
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
