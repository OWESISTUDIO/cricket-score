import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { Screen } from '@/ui/kit';
import { AppHeader } from '@/ui/AppHeader';
import { BatBallMark } from '@/ui/BrandMark';
import { openCreateSheet } from '@/ui/CreateSheet';
import { JoinSheet } from '@/ui/JoinSheet';
import { Rise, Squish } from '@/ui/Motion';
import { APP_VERSION, installUpdate, useUpdate } from '@/update/useUpdate';
import { Text } from '@/ui/Text';
import { space, useColors, useIsDark } from '@/ui/tokens';

/** Tile icons are fixed navy like the Gemini design, in both light and dark mode. */
const TILE_NAVY = '#1B2A5E';
/** Sharp light-blue stadium photo behind the home content (the old pale watercolour
    wash is what made the screen read milky and low-resolution). */
const STADIUM = require('../../assets/images/stadium-blue.jpg') as number;

/**
 * Home, Gemini style: navy header, the red NEW card, four tiles — and nothing below them.
 * Live matches, results, stats and the tools live on the Matches tab now, not here.
 */
export default function Home() {
  const c = useColors();
  const dark = useIsDark();
  const [joinOpen, setJoinOpen] = useState(false);
  const { update, checking, checkForUpdate } = useUpdate();
  // Feedback for a manual check ("You're on the latest version" / "Could not check").
  const [checkNote, setCheckNote] = useState<string | null>(null);
  // True while a tapped update is being downloaded and hash-checked before opening.
  const [installing, setInstalling] = useState(false);

  // Manual re-check, from the same place the update banner lives.
  const onCheckForUpdate = async () => {
    setCheckNote(null);
    const result = await checkForUpdate();
    if (result.status === 'none') setCheckNote(`You're on the latest version · v${APP_VERSION}`);
    else if (result.status === 'error') setCheckNote('Could not check — tap to try again');
  };

  // Tap the banner: without a published checksum the URL opens as before; with one, the
  // APK is downloaded and hashed first, and only opens when the hash matches.
  const onUpdateTap = async () => {
    if (!update || installing) return;
    if (!update.sha256) {
      void Linking.openURL(update.url);
      return;
    }
    setInstalling(true);
    const result = await installUpdate(update);
    setInstalling(false);
    if (result.status === 'blocked') {
      Alert.alert(
        result.reason === 'mismatch' ? 'Update blocked' : 'Could not verify update',
        result.reason === 'mismatch'
          ? 'The downloaded file did not match the published checksum, so it was not installed. Please try again later.'
          : 'The update could not be checked before installing, so it was not opened. Check your connection and try again.',
      );
    }
  };

  // Two rows of two. "Scoring" opens the Join sheet: scan the QR or type the code of the
  // match running on the other device. Teams lives in the bottom nav, not here.
  const tiles: { icon: keyof typeof Ionicons.glyphMap; label: string; go: () => void }[] = [
    { icon: 'people', label: 'My Matches', go: () => router.replace('/matches' as never) },
    { icon: 'trophy', label: 'My Tournaments', go: () => router.replace('/tournaments' as never) },
    { icon: 'calendar', label: 'Future Events', go: () => router.push('/future' as never) },
    { icon: 'create', label: 'Scoring', go: () => setJoinOpen(true) },
  ];
  const rows = [tiles.slice(0, 2), tiles.slice(2)];

  return (
    <Screen nav="home">
      {/* Navy header: the shared top bar (AppHeader), same on every screen. */}
      <AppHeader />

      {update ? (
        <Squish accessibilityRole="button" accessibilityLabel={`Update available, version ${update.version}`} onPress={() => void onUpdateTap()} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#E8F6EE', borderWidth: 1, borderColor: '#BFE6CB', borderRadius: 16, padding: 12, marginBottom: space(3), marginTop: space(3) }}>
          <Ionicons name="arrow-down-circle" size={22} color="#1E7A4C" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800' }}>Update available · {update.version}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
              {installing ? 'Downloading & checking the file…' : update.notes ?? 'Tap to download the new version'}
            </Text>
            {update.sha256 ? null : (
              <Text style={{ color: '#9A6A00', fontSize: 12 }}>Not integrity-checked — no checksum was published for this version.</Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        </Squish>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Check for update" onPress={() => void onCheckForUpdate()} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, marginBottom: space(3), marginTop: space(3) }}>
          <Ionicons name="refresh" size={18} color={c.text} />
          <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>{checking ? 'Checking for updates…' : checkNote ?? 'Check for update'}</Text>
        </Pressable>
      )}

      {/* The crisp stadium behind the new card and the tiles. Nothing lives below them.
          The fade into the page background is kept short and low (480–560) so the stadium
          stays sharp behind all the content — the old 200dp veil washed the whole lower
          half milky. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(4), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
        <View style={{ gap: space(4) }}>
          <Rise i={0}>
            <LinearGradient colors={['#EC2A45', '#C8102E', '#8E0A1F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 5 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="New: create a match or tournament" onPress={() => openCreateSheet()} style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingVertical: 8, paddingHorizontal: 8 }}>
                <BatBallMark width={104} height={104} />
                <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.4)', marginHorizontal: 14 }} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: '#FFF', fontWeight: '900', fontSize: 50, textAlign: 'center' }}>+ NEW</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: 'rgba(255,255,255,0.9)', fontSize: 11, textAlign: 'center' }}>
                    Create a Match or Tournament
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#FFF" />
              </Pressable>
            </LinearGradient>
          </Rise>

          {/* Narrower than full width on purpose (FAISAL: the full-width tiles looked
              "dead" and stretched): the 2×2 block sits centred with generous side
              margins, so each tile is compact. Labels still fit in full at 12. */}
          <View style={{ marginHorizontal: 28, gap: space(4) }}>
            {rows.map((row, ri) => (
              <Rise key={ri} i={ri + 1} style={{ flexDirection: 'row', gap: space(2) }}>
                {row.map((t) => (
                  <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label} onPress={t.go} style={{ flex: 1, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.line, paddingVertical: 18, paddingHorizontal: 2, alignItems: 'center', gap: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}>
                    <Ionicons name={t.icon} size={30} color={TILE_NAVY} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: c.text }} numberOfLines={1}>
                      {t.label}
                    </Text>
                  </Pressable>
                ))}
              </Rise>
            ))}
          </View>
        </View>
      </View>

      <JoinSheet visible={joinOpen} onClose={() => setJoinOpen(false)} />
    </Screen>
  );
}
