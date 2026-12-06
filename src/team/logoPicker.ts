import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { newUid } from '@/live/random';

export type LogoPickResult = { ok: true; uri: string } | { ok: false; reason: 'denied' | 'cancelled' | 'failed' };

/**
 * Team logos come from the device gallery only — there is no URL field anywhere in
 * the app. The scorer picks one square-cropped image per team; on a phone the file
 * is copied into the app's own `team-logos/` folder, so the logo survives the
 * gallery picker cache being cleared and keeps working after a restart. On web
 * there is no app folder, so the picker URI itself is kept.
 */
export async function pickTeamLogo(): Promise<LogoPickResult> {
  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return { ok: false, reason: 'denied' };
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return { ok: false, reason: 'cancelled' };
    const uri = res.assets[0].uri;
    if (Platform.OS === 'web') return { ok: true, uri };
    try {
      // Same pattern as voice clips: the legacy file-system module, loaded lazily.
      const FS = await import('expo-file-system/legacy');
      const dir = `${FS.documentDirectory ?? ''}team-logos/`;
      await FS.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
      const to = `${dir}logo-${newUid()}.jpg`;
      await FS.copyAsync({ from: uri, to });
      return { ok: true, uri: to };
    } catch {
      // The copy is a durability nicety, not the pick: a picker URI still shows the logo.
      return { ok: true, uri };
    }
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
