import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { lastAccountProblem } from '@/accounts/errors';
import { loadPlan, savePlan, type LivePlan } from '@/accounts/plan';
import { setVoicePrefs, useVoicePrefs } from '@/scoring/Voice';
import { loadStreamKeys } from '@/store/streamKeys';
import { AccountsGroup } from '@/team/AccountsCard';
import { Screen } from '@/ui/kit';
import { Choices, Group, Row, Toggle } from '@/ui/SettingsKit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';

const BLUE = '#1A6FD1';
const GREEN = '#1E9E5A';
const PURPLE = '#6C4BD8';
const ORANGE = '#E8862A';
const GREY = '#6B6B73';

/**
 * The app's settings in plain groups: accounts, how a live looks and sounds by default,
 * commentary, and help. Each match's camera has the same quick settings.
 */
export default function Settings() {
  const c = useColors();
  const voice = useVoicePrefs();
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
  const problem = lastAccountProblem();

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings' }} />
      <Text style={{ fontWeight: '800', fontSize: 28, marginBottom: space(1) }}>Settings</Text>
      <Text style={{ color: c.muted, marginBottom: space(6) }}>Har match ke camera mein bhi yahi settings milti hain.</Text>

      <AccountsGroup />

      <Group title="Live ka andaz" footer="Naye live par yahi chalega. Camera ke ⚙ se har match mein badal sakte hain.">
        <Row first icon="phone-landscape-outline" colour={BLUE} title="Video ka rukh" below={<Choices value={plan?.way ?? 'landscape'} options={[['landscape', 'Horizontal (TV)'], ['portrait', 'Vertical (Reels)']]} onChange={(v) => change({ way: v })} />} />
        <Row icon="sparkles-outline" colour={PURPLE} title="Quality" below={<Choices value={String(plan?.quality ?? 1080)} options={[['1080', 'Full HD 1080p'], ['720', 'HD 720p · kam net']]} onChange={(v) => change({ quality: v === '720' ? 720 : 1080 })} />} />
        <Row icon="albums-outline" colour={ORANGE} title="Score bar ka size" below={<Choices value={plan?.barSize ?? 'small'} options={[['small', 'Chhota'], ['medium', 'Darmiyana']]} onChange={(v) => change({ barSize: v })} />} />
        <Row icon="mic-outline" colour={GREEN} title="Mic" sub="Ground ki aawaz live mein" right={<Toggle value={plan?.mic ?? true} onChange={(v) => change({ mic: v })} />} />
        <Row icon="recording-outline" title="Recording" sub="Highlights, reel aur replay ke liye · ~2 GB fi ghanta" right={<Toggle value={plan?.record ?? true} onChange={(v) => change({ record: v })} />} />
        <Row icon="logo-facebook" colour="#1877F2" title="Facebook profile live kaun dekhe" below={<Choices value={plan?.fbPrivacy ?? 'EVERYONE'} options={[['EVERYONE', 'Public'], ['ALL_FRIENDS', 'Friends'], ['SELF', 'Sirf main']]} onChange={(v) => change({ fbPrivacy: v })} />} />
      </Group>

      <Group title="Commentary">
        <Row first icon="megaphone-outline" title="Aawaz wali commentary" sub="Six! Four! Wide ball! Out!…" right={<Toggle value={voice.on} onChange={(v) => setVoicePrefs({ on: v })} />} />
        {voice.on ? (
          <>
            <Row icon="language-outline" colour={BLUE} title="Zaban" below={<Choices value={voice.lang} options={[['ur', 'Urdu'], ['en', 'English']]} onChange={(v) => setVoicePrefs({ lang: v })} />} />
            <Row icon="list-outline" colour={GREY} title="Har ball par" sub="Dot aur single bhi bole" right={<Toggle value={voice.everyBall} onChange={(v) => setVoicePrefs({ everyBall: v })} />} />
            <Row icon="people-outline" colour={ORANGE} title="Crowd ka shor" sub="4, 6 aur wicket par" right={<Toggle value={voice.crowd} onChange={(v) => setVoicePrefs({ crowd: v })} />} />
          </>
        ) : null}
        <Row icon="mic-circle-outline" colour={PURPLE} title="Apni aawaz record karein" sub="Apne jumle aur khiladiyon ke naam" onPress={() => router.push('/voice' as never)} />
      </Group>

      <Group title="Madad">
        <Row first icon="phone-portrait-outline" colour={BLUE} title="Doosra phone jorein" onPress={() => router.push('/join' as never)} />
        <Row icon="logo-facebook" colour="#1877F2" title="Facebook live private ja raha hai?" sub="App ki visibility Public karein" onPress={() => void Linking.openURL('https://www.facebook.com/settings/?tab=business_tools')} />
        <Row icon="logo-youtube" colour="#FF0000" title="YouTube par live on karein" sub="Pehli dafa 24 ghante lagte hain" onPress={() => void Linking.openURL('https://www.youtube.com/features')} />
        <Row icon="shield-checkmark-outline" colour={GREEN} title="Privacy policy" onPress={() => router.push('/privacy' as never)} />
      </Group>

      {problem ? (
        <Group title="Aakhri masla (madad ke liye bhejein)">
          <View style={{ padding: space(4) }}>
            <Text selectable style={{ color: c.muted, fontSize: 12 }}>
              {new Date(problem.at).toLocaleTimeString()} · {problem.text}
            </Text>
          </View>
        </Group>
      ) : null}

      <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginBottom: space(10) }}>Cricket with Moosa</Text>
    </Screen>
  );
}
