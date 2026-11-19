import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { lastAccountProblem } from '@/accounts/errors';
import { loadPlan, savePlan, type LivePlan } from '@/accounts/plan';
import { VoiceControls } from '@/scoring/Voice';
import { loadStreamKeys } from '@/store/streamKeys';
import { AccountsCard } from '@/team/AccountsCard';
import { Card, Screen, Title } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/**
 * The app's own settings: accounts, how a live looks and sounds by default, commentary, and
 * where to find help. Each match's camera has its own quick settings too.
 */
export default function Settings() {
  const c = useColors();
  const [plan, setPlan] = useState<LivePlan | null>(null);

  useEffect(() => {
    void loadStreamKeys().then(async (k) => setPlan(await loadPlan({ youtube: !!k.youtube.trim(), facebook: !!k.facebook.trim() })));
  }, []);

  const change = (patch: Partial<LivePlan>) => {
    if (!plan) return;
    const next = { ...plan, ...patch };
    setPlan(next);
    void savePlan(next);
  };

  const chips = <T extends string>(value: T, options: Array<[T, string]>, onChange: (v: T) => void) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? c.primary : c.line, backgroundColor: on ? c.primarySoft : c.surface }}>
            <Text style={{ fontWeight: '700', color: on ? c.primary : c.text }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings' }} />
      <Title sub="Har match ke camera mein bhi yahi settings hain">Settings</Title>
      <View style={{ gap: space(4) }}>
        <AccountsCard />

        <Card style={{ gap: space(3) }}>
          <Text style={{ fontWeight: '800', fontSize: 17 }}>Live ka andaz (default)</Text>
          <Text style={{ fontWeight: '700' }}>Video ka rukh</Text>
          {chips(plan?.way ?? 'landscape', [['landscape', 'Horizontal (TV)'], ['portrait', 'Vertical (Reels)']], (v) => change({ way: v }))}
          <Text style={{ fontWeight: '700' }}>Quality</Text>
          {chips(String(plan?.quality ?? 1080), [['1080', 'Full HD 1080p'], ['720', 'HD 720p (kam net)']], (v) => change({ quality: v === '720' ? 720 : 1080 }))}
          <Text style={{ fontWeight: '700' }}>Score bar</Text>
          {chips(plan?.barSize ?? 'small', [['small', 'Chhota'], ['medium', 'Darmiyana']], (v) => change({ barSize: v }))}
          <Text style={{ fontWeight: '700' }}>Mic</Text>
          {chips((plan?.mic ?? true) ? 'on' : 'off', [['on', 'Mic on'], ['off', 'Mic off']], (v) => change({ mic: v === 'on' }))}
          <Text style={{ fontWeight: '700' }}>Facebook profile live kaun dekhe</Text>
          {chips(plan?.fbPrivacy ?? 'EVERYONE', [['EVERYONE', 'Public'], ['ALL_FRIENDS', 'Friends'], ['SELF', 'Sirf main']], (v) => change({ fbPrivacy: v }))}
          <Text style={{ color: c.muted, fontSize: 12 }}>YouTube Public/Unlisted "Live kahan jaye" mein hai (upar).</Text>
        </Card>

        <Card style={{ gap: space(3) }}>
          <Text style={{ fontWeight: '800', fontSize: 17 }}>Aawaz wali commentary</Text>
          <VoiceControls />
        </Card>

        <Card style={{ gap: space(2) }}>
          <Text style={{ fontWeight: '800', fontSize: 17 }}>Madad</Text>
          {(
            [
              ['people', 'Doosra phone kaise jorein', () => router.push('/join' as never)],
              ['logo-facebook', 'Facebook live private ja raha hai? Visibility Public karein', () => void Linking.openURL('https://www.facebook.com/settings/?tab=business_tools')],
              ['logo-youtube', 'YouTube par live on karein (pehli dafa 24 ghante)', () => void Linking.openURL('https://www.youtube.com/features')],
              ['shield-checkmark', 'Privacy policy', () => router.push('/privacy' as never)],
            ] as const
          ).map(([icon, label, onPress]) => (
            <Pressable key={label} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
              <Ionicons name={icon} size={20} color={c.primary} />
              <Text style={{ flex: 1, fontWeight: '600' }}>{label}</Text>
              <Ionicons name="chevron-forward" size={18} color={c.muted} />
            </Pressable>
          ))}
          {lastAccountProblem() ? (
            <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(3), marginTop: space(2) }}>
              <Text style={{ fontWeight: '700', fontSize: 13 }}>Aakhri masle ki tafseel (madad ke liye bhejein)</Text>
              <Text selectable style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>
                {new Date(lastAccountProblem()?.at ?? 0).toLocaleTimeString()} · {lastAccountProblem()?.text}
              </Text>
            </View>
          ) : null}
        </Card>
      </View>
    </Screen>
  );
}
