import { Stack, router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { lastAccountProblem } from '@/accounts/errors';
import { loadPlan, savePlan, type LivePlan } from '@/accounts/plan';
import { setVoicePrefs, useVoicePrefs } from '@/scoring/Voice';
import { describeImport, exportBackup, importBackup } from '@/store/backup';
import { loadStreamKeys } from '@/store/streamKeys';
import { AccountsGroup } from '@/team/AccountsCard';
import { Screen } from '@/ui/kit';
import { Choices, Group, Row, Toggle } from '@/ui/SettingsKit';
import { usePro } from '@/pro/license';
import { Text } from '@/ui/Text';
import { space, setThemePref, useColors, useThemePref, type ThemeMode } from '@/ui/tokens';

const BLUE = '#1A6FD1';
const GREEN = '#1E9E5A';
const PURPLE = '#6C4BD8';
const ORANGE = '#E8862A';
const GREY = '#6B6B73';

/** The app's settings: accounts, live defaults, commentary and help. Short words, one line each. */
export default function Settings() {
  const pro = usePro();
  const c = useColors();
  const theme = useThemePref();
  const voice = useVoicePrefs();
  const [plan, setPlan] = useState<LivePlan | null>(null);
  const [backupNote, setBackupNote] = useState<string | null>(null);

  const doBackup = async () => {
    setBackupNote(null);
    try {
      const text = exportBackup();
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        a.download = 'cricket-with-moosa-backup.json';
        a.click();
        setBackupNote('Backup file downloaded.');
        return;
      }
      const FS = await import('expo-file-system/legacy');
      const uri = `${FS.cacheDirectory ?? ''}cricket-with-moosa-backup.json`;
      await FS.writeAsStringAsync(uri, text);
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Matches backup' });
    } catch {
      setBackupNote('Could not make the backup. Try again.');
    }
  };

  const doRestore = async () => {
    setBackupNote(null);
    try {
      const pick = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
      const file = pick.canceled ? null : pick.assets[0];
      if (!file) return;
      const text = Platform.OS === 'web' ? await (await fetch(file.uri)).text() : await (await import('expo-file-system/legacy')).readAsStringAsync(file.uri);
      setBackupNote(describeImport(await importBackup(text)));
    } catch (e) {
      setBackupNote(e instanceof Error ? e.message : 'Could not open the backup.');
    }
  };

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
      <Group title="Pro">
        <Row first icon="star" colour="#D49A00" title={pro.active ? 'Pro is on' : 'Get Pro'} sub={pro.active && pro.until ? `Until ${new Date(pro.until).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Live, replays, highlights, all designs'} onPress={() => router.push('/pro' as never)} />
      </Group>

      <Group title="Appearance">
        <Row
          first
          icon="moon-outline"
          colour={PURPLE}
          title="Theme"
          right={
            <Choices<ThemeMode>
              compact
              value={theme}
              options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']]}
              onChange={setThemePref}
            />
          }
        />
      </Group>

      <AccountsGroup />

      <Group title="Live">
        <Row first icon="phone-landscape-outline" colour={BLUE} title="Orientation" below={<Choices value={plan?.way ?? 'landscape'} options={[['landscape', 'Landscape'], ['portrait', 'Portrait']]} onChange={(v) => change({ way: v })} />} />
        <Row icon="sparkles-outline" colour={PURPLE} title="Quality" right={<Choices compact value={String(plan?.quality ?? 1080)} options={[['1080', '1080p'], ['720', '720p']]} onChange={(v) => change({ quality: v === '720' ? 720 : 1080 })} />} />
        <Row icon="albums-outline" colour={ORANGE} title="Score bar" right={<Choices compact value={plan?.barSize ?? 'small'} options={[['small', 'Small'], ['medium', 'Medium']]} onChange={(v) => change({ barSize: v })} />} />
        <Row icon="mic-outline" colour={GREEN} title="Microphone" right={<Toggle value={plan?.mic ?? true} onChange={(v) => change({ mic: v })} />} />
        <Row icon="play-back" title="Instant replay" sub="Records by itself while the camera is open" right={<Toggle value={plan?.record ?? true} onChange={(v) => change({ record: v })} />} />
        <Row icon="download-outline" colour="#1E7A4C" title="Save full match video" sub="To the gallery, about 2 GB an hour" right={<Toggle value={!!plan?.saveFull} onChange={(v) => change({ saveFull: v, ...(v ? { record: true } : {}) })} />} />
        <Row icon="logo-facebook" colour="#1877F2" title="Facebook audience" below={<Choices value={plan?.fbPrivacy ?? 'EVERYONE'} options={[['EVERYONE', 'Public'], ['ALL_FRIENDS', 'Friends'], ['SELF', 'Only me']]} onChange={(v) => change({ fbPrivacy: v })} />} />
      </Group>

      <Group title="Commentary">
        <Row first icon="megaphone-outline" title="Voice commentary" right={<Toggle value={voice.on} onChange={(v) => setVoicePrefs({ on: v })} />} />
        {voice.on ? (
          <>
            <Row icon="language-outline" colour={BLUE} title="Language" right={<Choices compact value={voice.lang} options={[['ur', 'Urdu'], ['en', 'English']]} onChange={(v) => setVoicePrefs({ lang: v })} />} />
            <Row icon="chatbubbles-outline" colour="#E08A1E" title="Style" sub={voice.style === 'short' ? 'One word: Six! Out!' : 'Lively lines with names'} right={<Choices compact value={voice.style === 'short' ? 'short' : 'full'} options={[['full', 'Full'], ['short', 'Short']]} onChange={(v) => setVoicePrefs({ style: v })} />} />
            <Row icon="list-outline" colour={GREY} title="Every ball" right={<Toggle value={voice.everyBall} onChange={(v) => setVoicePrefs({ everyBall: v })} />} />
            <Row icon="people-outline" colour={ORANGE} title="Crowd sound" right={<Toggle value={voice.crowd} onChange={(v) => setVoicePrefs({ crowd: v })} />} />
          </>
        ) : null}
        <Row icon="mic-circle-outline" colour={PURPLE} title="My voice clips" onPress={() => router.push('/voice' as never)} />
      </Group>

      <Group title="Backup">
        <Row first icon="share-outline" colour={BLUE} title="Share backup" sub="Matches and tournaments as one file" onPress={() => void doBackup()} />
        <Row icon="download-outline" colour={GREEN} title="Restore backup" sub="Adds what is missing, never overwrites" onPress={() => void doRestore()} />
        {backupNote ? (
          <View style={{ padding: space(4) }}>
            <Text style={{ color: c.muted, fontSize: 12 }}>{backupNote}</Text>
          </View>
        ) : null}
      </Group>

      <Group title="Help">
        <Row first icon="phone-portrait-outline" colour={BLUE} title="Join with another phone" onPress={() => router.push('/join' as never)} />
        <Row icon="logo-facebook" colour="#1877F2" title="Facebook live is private?" onPress={() => void Linking.openURL('https://www.facebook.com/settings/?tab=business_tools')} />
        <Row icon="logo-youtube" colour="#FF0000" title="Turn on YouTube live" onPress={() => void Linking.openURL('https://www.youtube.com/features')} />
        <Row icon="shield-checkmark-outline" colour={GREEN} title="Privacy policy" onPress={() => router.push('/privacy' as never)} />
      </Group>

      {problem ? (
        <Group title="Last problem">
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
