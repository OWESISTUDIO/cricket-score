import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { loadMatches } from '@/store/matches';
import { loadTournaments } from '@/store/tournaments';
import { useColors } from '@/ui/tokens';

export default function RootLayout() {
  const c = useColors();
  const scheme = useColorScheme();

  useEffect(() => {
    void loadMatches();
    void loadTournaments();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Cricket with Moosa' }} />
        <Stack.Screen name="new" options={{ title: 'Naya match' }} />
        <Stack.Screen name="stats" options={{ title: 'Players' }} />
        <Stack.Screen name="tournaments/index" options={{ title: 'Tournaments' }} />
        <Stack.Screen name="match/[id]" options={{ title: 'Scoring' }} />
        <Stack.Screen name="live/[code]" options={{ title: 'Live' }} />
        <Stack.Screen name="overlay/[code]" options={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />
      </Stack>
    </SafeAreaProvider>
  );
}
