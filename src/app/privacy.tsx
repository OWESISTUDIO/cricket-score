import { Stack } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { Card, Screen, Title } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { space, useColors, useIsDark } from '@/ui/tokens';

/** Sharp light-blue stadium photo behind the policy, like Home and My Teams. */
const STADIUM = require('../../assets/images/stadium-blue.jpg') as number;

const UPDATED = '6 December 2026';
/** Support contact shown to the public (owner-provided, 2026-12-06). */
const CONTACT = 'okkmoosa2@gmail.com';

const SECTIONS: { h: string; p: string[] }[] = [
  {
    h: 'What the app is',
    p: ['Cricket with Moosa is a cricket scoring and live-streaming app. You score a match on your phone, and can stream it with the scoreboard to YouTube and Facebook.'],
  },
  {
    h: 'What stays on your phone',
    p: [
      'Matches, players, scores, voice clips and stream keys are saved only on your device.',
      'If you connect YouTube or Facebook, the sign-in is kept on your device (Google keeps its own sign-in; Facebook access is kept in the phone\'s secure storage). It is never sent to us.',
    ],
  },
  {
    h: 'What YouTube and Facebook access is used for',
    p: [
      'YouTube (scope youtube): only to create a live broadcast on your channel when you press Live, connect the video to it, and end it when you stop.',
      'Facebook (public_profile, publish_video, pages_show_list, pages_read_engagement, pages_manage_posts): to show your name and the Pages you manage so you can choose where to go live, to create the live video there, and to end it when you stop.',
      'The app does not read your messages, friends, comments or other posts, does not post anything except the live video you start, and does not share or sell any data.',
      "The app's use of information received from Google APIs follows the Google API Services User Data Policy, including the Limited Use requirements.",
    ],
  },
  {
    h: 'Live score links',
    p: ['When you share a live score link, the match score (team and player names, runs, wickets) is sent through a public message relay so viewers can follow it. Do not put private details in names.'],
  },
  {
    h: 'Deleting your data',
    p: [
      'In the app: Settings, then Remove next to YouTube or Facebook removes the connection from your phone. Uninstalling the app deletes everything it saved.',
      'You can also remove the app\'s access at any time: Google Account, then Security, then Third-party connections; Facebook, then Settings, then Apps and websites.',
      'We keep no copy of your data on any server, so there is nothing else to delete.',
      ...(CONTACT ? [`Questions: ${CONTACT}`] : []),
    ],
  },
];

/** Privacy policy and data deletion instructions (needed for Google and Meta verification). */
export default function Privacy() {
  const c = useColors();
  const dark = useIsDark();
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Privacy policy' }} />
      <Title sub={`Last updated ${UPDATED}`}>Privacy policy</Title>
      {/* Crisp stadium behind the policy cards, fading into the page near the bottom only. */}
      <View style={{ position: 'relative', marginHorizontal: -space(5), paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4) }}>
        <Image source={STADIUM} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 560, opacity: dark ? 0.22 : 1 }} contentFit="cover" />
        <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', top: 480, left: 0, right: 0, height: 80 }} />
      <View style={{ gap: space(3) }}>
        {SECTIONS.map((s) => (
          <Card key={s.h} style={{ backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3, gap: space(2) }}>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>{s.h}</Text>
            {s.p.map((line) => (
              <Text key={line} style={{ color: c.text, fontSize: 14, lineHeight: 21 }}>
                {line}
              </Text>
            ))}
          </Card>
        ))}
      </View>
      </View>
    </Screen>
  );
}
