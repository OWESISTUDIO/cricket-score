import { Ionicons } from '@expo/vector-icons';
import { createAudioPlayer, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { radius, useColors } from '@/ui/tokens';

/** Plays one recorded clip and resolves when it ends (or after a safety timeout). */
export function playClip(uri: string | number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const player = createAudioPlayer(uri);
    const finish = () => {
      if (done) return;
      done = true;
      try {
        player.remove();
      } catch {
        // already gone
      }
      resolve();
    };
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) {
        sub.remove();
        finish();
      }
    });
    setTimeout(finish, 12_000);
    try {
      player.play();
    } catch {
      finish();
    }
  });
}

/**
 * Tap to record, tap again to keep it. Asks for the microphone the first time; a short message
 * says why if it is refused.
 */
export function RecordButton({ onDone, label = 'Record', small }: { onDone: (uri: string) => Promise<void>; label?: string; small?: boolean }) {
  const c = useColors();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      if (!recording) {
        const p = await requestRecordingPermissionsAsync();
        if (!p.granted) {
          setNote('Mic ki ijazat chahiye');
          return;
        }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRecording(true);
      } else {
        await recorder.stop();
        setRecording(false);
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
        if (recorder.uri) await onDone(recorder.uri);
      }
    } catch {
      setRecording(false);
      setNote('Record nahi ho saka');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ alignItems: 'flex-start', gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recording ? 'Recording band karein' : label}
        onPress={() => void toggle()}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingVertical: small ? 6 : 9,
          paddingHorizontal: small ? 10 : 14,
          borderRadius: radius.pill,
          backgroundColor: recording ? c.live : c.primarySoft,
          opacity: busy ? 0.6 : 1,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        })}
      >
        <Ionicons name={recording ? 'stop' : 'mic'} size={small ? 15 : 18} color={recording ? '#FFFFFF' : c.primary} />
        <Text style={{ color: recording ? '#FFFFFF' : c.primary, fontWeight: '700', fontSize: small ? 12 : 14 }}>{recording ? 'Band karein' : label}</Text>
      </Pressable>
      {note ? <Text style={{ color: c.danger, fontSize: 12 }}>{note}</Text> : null}
    </View>
  );
}
