import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { radius, space, useColors } from './tokens';

export type Tab = 'home' | 'tournaments' | 'players';

const TABS: Array<{ id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; on: keyof typeof Ionicons.glyphMap; href: string }> = [
  { id: 'home', label: 'Home', icon: 'home-outline', on: 'home', href: '/' },
  { id: 'tournaments', label: 'Tournaments', icon: 'trophy-outline', on: 'trophy', href: '/tournaments' },
  { id: 'players', label: 'Players', icon: 'people-outline', on: 'people', href: '/stats' },
];

/** Desktop and big tablets get a side rail; phones a floating bar at the bottom. */
export const WIDE = 900;
export function useWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}

const go = (href: string) => router.replace(href as never);

/** Floating pill at the bottom of the screen with a raised "new match" button in the middle. */
export function BottomNav({ active }: { active: Tab }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const items = [TABS[0], TABS[1], null, TABS[2]];
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: space(4), right: space(4), bottom: Math.max(insets.bottom, space(3)) + 4, alignItems: 'center' }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: '100%',
          maxWidth: 520,
          backgroundColor: c.glass,
          borderColor: c.glassEdge,
          borderWidth: 1,
          borderRadius: radius.pill,
          padding: 6,
          shadowColor: '#000',
          shadowOpacity: 0.12,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
        }}
      >
        {items.map((t) =>
          t ? (
            <Pressable
              key={t.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: t.id === active }}
              onPress={() => t.id !== active && go(t.href)}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.pill, backgroundColor: t.id === active ? c.primarySoft : 'transparent' }}
            >
              <Ionicons name={t.id === active ? t.on : t.icon} size={22} color={t.id === active ? c.primary : c.text} />
              <Text style={{ fontSize: 11, marginTop: 2, color: t.id === active ? c.primary : c.text, fontWeight: t.id === active ? '700' : '500' }}>{t.label}</Text>
            </Pressable>
          ) : (
            <Pressable
              key="new"
              accessibilityRole="button"
              accessibilityLabel="Naya match"
              onPress={() => router.push('/new')}
              style={({ pressed }) => ({
                width: 56,
                height: 56,
                marginHorizontal: 6,
                borderRadius: 28,
                backgroundColor: c.primary,
                alignItems: 'center',
                justifyContent: 'center',
                transform: [{ scale: pressed ? 0.94 : 1 }],
                shadowColor: c.primary,
                shadowOpacity: 0.35,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 6 },
                elevation: 8,
              })}
            >
              <Ionicons name="add" size={30} color={c.onPrimary} />
            </Pressable>
          ),
        )}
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
      <Pressable
        onPress={() => router.push('/new')}
        style={({ pressed }) => ({ marginTop: space(6), marginBottom: space(4), flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.primary, borderRadius: radius.pill, paddingVertical: 12, paddingHorizontal: 18, opacity: pressed ? 0.9 : 1 })}
      >
        <Ionicons name="add-circle" size={20} color={c.onPrimary} />
        <Text style={{ color: c.onPrimary, fontWeight: '700' }}>Naya match</Text>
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
