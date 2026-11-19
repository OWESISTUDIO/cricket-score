import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { GOOGLE, META } from '@/accounts/config';
import { accountText } from '@/accounts/errors';
import { facebookTargets, startFacebook, type FbTarget } from '@/accounts/facebookApi';
import { startYouTube, type LiveSession } from '@/accounts/youtubeApi';
import { Card, Screen, Title } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';

/**
 * A laptop-only check of the account route before an APK is built: the same startYouTube /
 * startFacebook code as the phone, with browser logins, and a test video sent with ffmpeg.
 * Shows nothing in a production build.
 */

interface TokenClient {
  requestAccessToken: () => void;
}
interface GoogleGsi {
  accounts: { oauth2: { initTokenClient: (o: { client_id: string; scope: string; callback: (r: { access_token?: string; error?: string }) => void }) => TokenClient } };
}

function loadGsi(): Promise<GoogleGsi> {
  const w = window as unknown as { google?: GoogleGsi };
  if (w.google) return Promise.resolve(w.google);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => (w.google ? resolve(w.google) : reject(new Error('gsi')));
    s.onerror = () => reject(new Error('gsi'));
    document.head.appendChild(s);
  });
}

function ffmpegLine(url: string, label: string): string {
  const text = `Cricket with Moosa - ${label} test`;
  return `ffmpeg -re -f lavfi -i testsrc2=size=1280x720:rate=30 -f lavfi -i sine=frequency=440 -t 120 -vf "drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='${text}':fontcolor=white:fontsize=44:box=1:boxcolor=0xD10F25@0.9:boxborderw=18:x=(w-tw)/2:y=h-120" -c:v libx264 -preset veryfast -b:v 2500k -maxrate 2500k -bufsize 5000k -g 60 -pix_fmt yuv420p -c:a aac -b:a 128k -ar 44100 -f flv "${url}"`;
}

export default function TestLive() {
  const c = useColors();
  const [ytToken, setYtToken] = useState<string | null>(null);
  const [fbTargets, setFbTargets] = useState<FbTarget[]>([]);
  const [fbPick, setFbPick] = useState<string>('');
  const [log, setLog] = useState<string[]>([]);
  const [cmd, setCmd] = useState<{ yt?: string; fb?: string }>({});
  const live = useRef<{ yt?: LiveSession; fb?: LiveSession }>({});
  const say = (line: string) => setLog((l) => [`${new Date().toLocaleTimeString()}  ${line}`, ...l]);

  // Facebook comes back to this page with the token after the login redirect.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const token = hash.get('access_token');
    const err = hash.get('error_description') ?? hash.get('error');
    if (err) say(`Facebook login: ${err}`);
    if (!token) return;
    window.history.replaceState(null, '', window.location.pathname);
    say('Facebook login ho gaya. Profile aur Pages la raha hoon…');
    facebookTargets(token)
      .then((list) => {
        setFbTargets(list);
        setFbPick((list.find((t) => t.kind === 'page') ?? list[0]).id);
        say(`Facebook: ${list.map((t) => `${t.kind === 'page' ? 'Page' : 'Profile'} "${t.name}"`).join(', ')}`);
      })
      .catch((e: unknown) => say(`Facebook list: ${accountText('Facebook', e)} (${e instanceof Error ? e.message : ''})`));
  }, []);

  if (!__DEV__ || Platform.OS !== 'web') {
    return (
      <Screen>
        <Text>Yeh sirf laptop par test ke liye hai.</Text>
      </Screen>
    );
  }

  const googleLogin = async () => {
    try {
      const g = await loadGsi();
      g.accounts.oauth2
        .initTokenClient({
          client_id: GOOGLE.webClientId,
          scope: GOOGLE.scopes.join(' '),
          callback: (r) => {
            if (r.access_token) {
              setYtToken(r.access_token);
              say('YouTube login ho gaya.');
            } else say(`YouTube login nahi hua: ${r.error ?? ''}`);
          },
        })
        .requestAccessToken();
    } catch {
      say('Google ka login page load nahi hua (internet?).');
    }
  };

  const facebookLogin = () => {
    const params = new URLSearchParams({ client_id: META.appId, redirect_uri: `${window.location.origin}/test-live`, response_type: 'token' });
    if (META.configId) params.set('config_id', META.configId);
    else params.set('scope', META.scopes.join(','));
    window.location.href = `https://www.facebook.com/v22.0/dialog/oauth?${params.toString()}`;
  };

  const ytStart = async () => {
    if (!ytToken) return;
    say('YouTube par live bana raha hoon (Unlisted)…');
    try {
      const s = await startYouTube(ytToken, { title: 'Test live - Cricket with Moosa', privacy: 'unlisted' });
      live.current.yt = s;
      setCmd((x) => ({ ...x, yt: ffmpegLine(s.url, 'YouTube') }));
      say(`YouTube live ban gaya: ${s.watchUrl}  — ab neeche wali ffmpeg line chalayein.`);
    } catch (e) {
      say(`YouTube: ${accountText('YouTube', e)} (${e instanceof Error ? e.message : ''})`);
    }
  };

  const fbStart = async () => {
    const t = fbTargets.find((x) => x.id === fbPick);
    if (!t) return;
    say(`Facebook par live bana raha hoon (${t.name})…`);
    try {
      const s = await startFacebook(t, 'Test live - Cricket with Moosa');
      live.current.fb = s;
      setCmd((x) => ({ ...x, fb: ffmpegLine(s.url, 'Facebook') }));
      say(`Facebook live ban gaya: ${s.watchUrl}  — ab neeche wali ffmpeg line chalayein.`);
    } catch (e) {
      say(`Facebook: ${accountText('Facebook', e)} (${e instanceof Error ? e.message : ''})`);
    }
  };

  const end = async (which: 'yt' | 'fb') => {
    const s = live.current[which];
    if (!s) return;
    await s.end();
    live.current[which] = undefined;
    say(`${which === 'yt' ? 'YouTube' : 'Facebook'} live khatam kar diya.`);
  };

  const btn = (label: string, onPress: () => void, on = true) => (
    <Pressable disabled={!on} onPress={onPress} style={{ backgroundColor: on ? c.primary : c.surface2, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 }}>
      <Text style={{ color: on ? '#FFF' : c.muted, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );

  const copyBox = (line?: string) =>
    line ? (
      <Pressable onPress={() => void navigator.clipboard.writeText(line).then(() => say('ffmpeg line copy ho gayi. Terminal mein "! " ke baad paste karein.'))}>
        <Text style={{ fontFamily: 'monospace', fontSize: 11, color: c.muted, backgroundColor: c.surface2, padding: 10, borderRadius: 10 }} numberOfLines={3}>
          {line}
        </Text>
        <Text style={{ color: c.primary, fontWeight: '700', marginTop: 4 }}>Copy karne ke liye dabayein</Text>
      </Pressable>
    ) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Live test (laptop)' }} />
      <Title sub="Wahi code jo APK mein jayega — login, live banana, video, khatam">Account se live: test</Title>
      <View style={{ gap: space(3) }}>
        <Card style={{ gap: space(2) }}>
          <Text style={{ fontWeight: '800', fontSize: 16 }}>YouTube</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {btn(ytToken ? 'Login ho gaya ✓' : '1. Login', () => void googleLogin(), !ytToken)}
            {btn('2. Live banayein', () => void ytStart(), !!ytToken)}
            {btn('4. Khatam', () => void end('yt'), !!cmd.yt)}
          </View>
          {copyBox(cmd.yt)}
        </Card>
        <Card style={{ gap: space(2) }}>
          <Text style={{ fontWeight: '800', fontSize: 16 }}>Facebook</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {btn(fbTargets.length ? 'Login ho gaya ✓' : '1. Login', facebookLogin, !fbTargets.length)}
            {btn('2. Live banayein', () => void fbStart(), !!fbPick)}
            {btn('4. Khatam', () => void end('fb'), !!cmd.fb)}
          </View>
          {fbTargets.map((t) => (
            <Pressable key={t.id} onPress={() => setFbPick(t.id)}>
              <Text style={{ fontWeight: fbPick === t.id ? '800' : '500', color: fbPick === t.id ? c.primary : c.text }}>
                {fbPick === t.id ? '◉' : '○'} {t.kind === 'page' ? 'Page' : 'Profile'}: {t.name}
              </Text>
            </Pressable>
          ))}
          {copyBox(cmd.fb)}
        </Card>
        <Card style={{ gap: 4 }}>
          <Text style={{ fontWeight: '800' }}>Kya ho raha hai</Text>
          {log.length ? log.map((l, i) => <Text key={`${String(i)}-${l}`} style={{ fontSize: 13 }}>{l}</Text>) : <Text style={{ color: c.muted }}>Abhi kuch nahi.</Text>}
        </Card>
      </View>
    </Screen>
  );
}
