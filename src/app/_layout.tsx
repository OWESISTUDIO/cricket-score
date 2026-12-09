import {
  Poppins_400Regular,
  Poppins_400Regular_Italic,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_700Bold_Italic,
  Poppins_800ExtraBold,
  Poppins_800ExtraBold_Italic,
  useFonts,
} from '@expo-google-fonts/poppins';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, router, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { allMatches, loadMatches } from '@/store/matches';
import { loadTeams } from '@/team/teams';
import { startTeamHosts } from '@/team/host';
import { loadTournaments } from '@/store/tournaments';
import { loadRole, loadViewerPrefs } from '@/store/role';
import { LiveAlertWatcher } from '@/live/LiveAlertWatcher';
import { loadScoreboardSize } from '@/design/scoreboardSize';
import { useColors } from '@/ui/tokens';
import { CreateSheet } from '@/ui/CreateSheet';
import { LaunchIntro } from '@/ui/LaunchIntro';
import { startProConfig } from '@/pro/config';
import { refreshPro } from '@/pro/license';

export default function RootLayout() {
  const c = useColors();
  // The app's face. If loading fails the system font is used rather than a blank screen.
  const [fontsLoaded, fontError] = useFonts({
    Poppins_400Regular,
    Poppins_400Regular_Italic,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_700Bold_Italic,
    Poppins_800ExtraBold,
    Poppins_800ExtraBold_Italic,
    // Icon font loads with the rest, so a slow first fetch is waited for (or skipped) here
    // instead of surfacing as an error from inside an icon.
    ...Ionicons.font,
    // MaterialCommunityIcons is used too (ErrorBoundary's cricket icon); without it the icon
    // can render as an empty box on phones that never loaded the font elsewhere.
    ...MaterialCommunityIcons.font,
  });

  useEffect(() => {
    loadMatches()
      .then(() => {
        startTeamHosts();
        // Teams load after matches so a first run can import the teams already in them.
        return loadTeams(allMatches());
      })
      .then(() => {
        // Saved logos get one background-removal pass (FAISAL, 2026-12-09):
        // a gallery logo saved before the cleaner existed has its white box
        // taken off in the background, once — already-cleaned files are
        // skipped, and a failure never surfaces here.
        import('@/team/logoBgClean')
          .then((m) => m.cleanStoredLogos())
          .catch(() => undefined);
      })
      .catch((e: unknown) => console.error(e));
    loadTournaments().catch((e: unknown) => console.error(e));
    // The two-role front door (phase 8): which role this phone chose, and a
    // viewer's follow choices — the home gate reads both.
    loadRole().catch(() => undefined);
    loadViewerPrefs().catch(() => undefined);
    // The scoreboard size choice (item 85): read before the camera or a live
    // page first asks for it.
    loadScoreboardSize().catch(() => undefined);
    // Pro: this phone's licence, and the owner's latest prices.
    refreshPro().catch(() => undefined);
    startProConfig().catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPro().catch(() => undefined);
    });
    return () => subscription.remove();
  }, []);

  // The intro starts at once (same dark as the splash) while the fonts load underneath; the
  // app itself appears once they are in. The intro stays mounted in one place throughout.
  const ready = fontsLoaded || !!fontError;

  return (
    <SafeAreaProvider>
      {/* The app is light only (no dark mode), so the bar always takes dark icons. */}
      <StatusBar style="dark" />
      {ready ? (
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: fontsLoaded ? 'Poppins_700Bold' : undefined, fontWeight: fontsLoaded ? undefined : '700' },
          contentStyle: { backgroundColor: c.bg },
          // Always a way out: back when there is a page behind, otherwise home (a page opened
          // straight from a link or after a replace has nothing behind it).
          headerLeft: ({ canGoBack }) => (
            <Pressable
              accessibilityLabel={canGoBack ? 'Back' : 'Home'}
              hitSlop={10}
              onPress={() => (canGoBack ? router.back() : router.replace('/'))}
              style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginRight: 6 }}
            >
              <Ionicons name={canGoBack ? 'arrow-back' : 'home-outline'} size={22} color={c.text} />
            </Pressable>
          ),
          // No side-sliding between screens (FAISAL: it made the app feel slow) — a
          // short fade only, so moving around feels instant.
          animation: 'fade',
          animationDuration: 150,
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Cricket with Moosa', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="new" options={{ title: 'New match', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="voice" options={{ title: 'My voice' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="videos" options={{ title: 'Videos', headerShown: false }} />
        <Stack.Screen name="design" options={{ title: 'Scoreboard design', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="join" options={{ title: 'Join', headerShown: false }} />
        <Stack.Screen name="authorize" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="stats" options={{ title: 'Player rankings' }} />
        <Stack.Screen name="matches" options={{ title: 'Matches', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="future" options={{ title: 'Future Events', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="teams" options={{ title: 'Teams', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="teams/new" options={{ title: 'Create Team', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="teams/[id]" options={{ title: 'Team' }} />
        <Stack.Screen name="tournaments/new" options={{ title: 'New tournament' }} />
        <Stack.Screen name="player/[name]" options={{ title: 'Player' }} />
        <Stack.Screen name="pro" options={{ title: 'Pro' }} />
        <Stack.Screen name="highlights/index" options={{ title: 'Highlights' }} />
        <Stack.Screen name="tournaments/index" options={{ title: 'Tournaments', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="toss/[id]" options={{ title: 'Toss', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="match/[id]" options={{ title: 'Scoring' }} />
        <Stack.Screen name="live/[code]" options={{ title: 'Live' }} />
        <Stack.Screen name="overlay/[code]" options={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />
        <Stack.Screen name="remote/[code]" options={{ title: 'Join' }} />
        <Stack.Screen name="camera/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="scorecard/[id]" options={{ title: 'Scorecard' }} />
        <Stack.Screen name="poster/[id]" options={{ title: 'Match Poster', headerShown: false }} />
        <Stack.Screen name="edit/[id]" options={{ title: 'Edit match' }} />
        <Stack.Screen name="players/[id]" options={{ title: 'Players' }} />
        <Stack.Screen name="highlights/[id]" options={{ title: 'Highlights' }} />
        <Stack.Screen name="tournaments/[id]" options={{ title: 'Tournament' }} />
        <Stack.Screen name="role" options={{ title: 'Choose your role', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="viewer/index" options={{ title: 'Watch', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="viewer/team" options={{ title: 'My Team', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="viewer/card" options={{ title: 'My Stats Card', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="directory/index" options={{ title: 'Tournaments', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="directory/[code]" options={{ title: 'Tournament', headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="test-live" options={{ title: 'Live test (laptop)' }} />
      </Stack>
      ) : (
        <View style={{ flex: 1, backgroundColor: '#05070F' }} />
      )}
      {/* The create sheet is mounted once, here, so the Home NEW card opens it from any tab. */}
      <CreateSheet />
      {/* A viewer's live alerts (item 89): one watcher for the whole app —
          it only listens while a viewer follows a team, and fires a local
          notification when that team's match appears on the public list. */}
      <LiveAlertWatcher />
      <LaunchIntro ready={ready} />
    </SafeAreaProvider>
  );
}

/**
 * If a screen fails to draw, the scorer sees this instead of a blank page — and is told the
 * score is kept on this phone, and the app tries to save every ball as it is scored.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const c = useColors();
  console.error(error);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
      <MaterialCommunityIcons name="cricket" size={48} color={c.primary} />
      <Text style={{ color: c.text, fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Something went wrong</Text>
      <Text style={{ color: c.muted, textAlign: 'center', maxWidth: 360 }}>
        Fikar na karein — aap ka score is phone par rakha hai, aur app har ball ko score hotay hi save karnay ki koshish karti hai.
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Try again" onPress={() => void retry()} style={{ backgroundColor: c.primary, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999, marginTop: 8 }}>
        <Text style={{ color: c.onPrimary, fontWeight: '800' }}>Try again</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Go to Home" onPress={() => router.replace('/')} style={{ paddingHorizontal: 22, paddingVertical: 10 }}>
        <Text style={{ color: c.primary, fontWeight: '700' }}>Go to Home</Text>
      </Pressable>
    </View>
  );
}
