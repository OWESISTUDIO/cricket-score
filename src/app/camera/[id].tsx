import { Stack, useLocalSearchParams } from 'expo-router';
import { CameraStudio } from '@/camera/CameraStudio';
import { useMatch } from '@/store/matches';
import { Empty, Screen } from '@/ui/kit';

export default function Camera() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useMatch(id);
  if (!match) {
    return (
      <Screen>
        <Empty emoji="🔎" title="Match not found" text="Create a match first, then open the camera." />
      </Screen>
    );
  }
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <CameraStudio match={match} />
    </>
  );
}
