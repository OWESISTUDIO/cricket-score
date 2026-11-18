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
        <Empty emoji="🔎" title="Match nahi mila" text="Pehle match banayein, phir live camera kholein." />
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
