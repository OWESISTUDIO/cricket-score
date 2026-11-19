import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';
import type { MatchEvent, MatchSetup } from '@/engine/types';
import { speakLatest, type VoiceLang } from '@/engine/voice';
import { Text } from '@/ui/Text';
import { radius, useColors } from '@/ui/tokens';

/** Voice commentary settings, kept on this phone. */
export interface VoicePrefs {
  on: boolean;
  lang: VoiceLang;
  everyBall: boolean;
}

const KEY = 'voice-prefs-v1';
let prefs: VoicePrefs = { on: false, lang: 'ur', everyBall: false };
const listeners = new Set<() => void>();
let loaded = false;

function load(): void {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (!raw) return;
      const p = JSON.parse(raw) as Partial<VoicePrefs>;
      prefs = { ...prefs, ...p };
      listeners.forEach((l) => l());
    })
    .catch(() => undefined);
}

export function setVoicePrefs(next: Partial<VoicePrefs>): void {
  prefs = { ...prefs, ...next };
  listeners.forEach((l) => l());
  void AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => undefined);
  if (next.on === false) void Speech.stop();
}

export function useVoicePrefs(): VoicePrefs {
  load();
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => prefs,
  );
}

/**
 * Speaks each new entry while voice is on: big moments faster and higher, in the phone's
 * Hindi/Urdu or Indian-English voice. Undo stops whatever is being said and says nothing.
 */
export function useVoiceCommentary(setup: MatchSetup, events: readonly MatchEvent[]): void {
  const p = useVoicePrefs();
  const seen = useRef(events.length);
  useEffect(() => {
    const n = events.length;
    const forward = n > seen.current;
    seen.current = n;
    if (!p.on) return;
    if (!forward) {
      void Speech.stop();
      return;
    }
    for (const u of speakLatest(setup, events, p.lang, p.everyBall)) {
      Speech.speak(u.text, {
        language: p.lang === 'en' ? 'en-IN' : 'hi-IN',
        pitch: u.big ? 1.15 : 1.0,
        rate: u.big ? 1.1 : 1.0,
      });
    }
  }, [events, setup, p.on, p.lang, p.everyBall]);
}

/** On/off, Urdu/English and "every ball" — one compact row. */
export function VoiceControls() {
  const c = useColors();
  const p = useVoicePrefs();
  const chip = (on: boolean, label: string, onPress: () => void, icon?: keyof typeof Ionicons.glyphMap) => (
    <Pressable
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: on ? c.primary : c.glass, borderWidth: 1, borderColor: on ? c.primary : c.glassEdge }}
    >
      {icon ? <Ionicons name={icon} size={15} color={on ? c.onPrimary : c.text} /> : null}
      <Text style={{ color: on ? c.onPrimary : c.text, fontWeight: '600', fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      {chip(p.on, p.on ? 'Aawaz on' : 'Aawaz off', () => setVoicePrefs({ on: !p.on }), p.on ? 'volume-high' : 'volume-mute')}
      {p.on ? (
        <>
          {chip(p.lang === 'ur', 'Urdu', () => setVoicePrefs({ lang: 'ur' }))}
          {chip(p.lang === 'en', 'English', () => setVoicePrefs({ lang: 'en' }))}
          {chip(p.everyBall, 'Har ball', () => setVoicePrefs({ everyBall: !p.everyBall }))}
        </>
      ) : null}
    </View>
  );
}
