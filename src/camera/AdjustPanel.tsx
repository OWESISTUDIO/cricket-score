import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef } from 'react';
import { PanResponder, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/ui/Text';
import { DEFAULT_GRADE, isNeutralGrade, type GradeValues } from './grade';

const NAVY = 'rgba(13,20,40,0.96)';
const GOLD = '#FFC93C';
const RED = '#D10F25';

/**
 * One Adjust slider: a track with a gold fill and thumb, driven by a PanResponder
 * (the app ships no slider library). The value is -100..100, 0 in the middle;
 * dragging calls back on every move, so the picture grades live while sliding.
 */
function GradeSlider({
  icon,
  label,
  value,
  onChange,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  const width = useRef(0);
  // The responder is created once and must survive the re-render every value
  // change causes, so it calls the latest onChange through a ref.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  const set = (locationX: number) => {
    if (width.current <= 0) return;
    const fraction = Math.min(1, Math.max(0, locationX / width.current));
    onChangeRef.current(Math.round(fraction * 200 - 100));
  };
  // The handlers read only refs; the manual memoization is intentional — the
  // responder must be created once — and the compiler cannot preserve it because
  // the handlers legitimately close over refs.
  /* eslint-disable react-hooks/refs */
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => set(e.nativeEvent.locationX),
        onPanResponderMove: (e) => set(e.nativeEvent.locationX),
      }),
    [],
  );
  /* eslint-enable react-hooks/refs */
  const fill = (value + 100) / 200;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 30, alignItems: 'center' }}>
        <Ionicons name={icon} size={20} color="#FFF" />
      </View>
      <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13, width: 78 }}>{label}</Text>
      <View
        {...responder.panHandlers}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        style={{ flex: 1, height: 34, justifyContent: 'center' }}
      >
        <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)' }}>
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${String(fill * 100)}%`, borderRadius: 2, backgroundColor: GOLD }} />
        </View>
        {/* The centre tick: 0, the picture as shot. */}
        <View style={{ position: 'absolute', left: '50%', top: 9, width: 2, height: 16, marginLeft: -1, backgroundColor: 'rgba(255,255,255,0.45)', borderRadius: 1 }} />
        <View
          style={{
            position: 'absolute',
            left: `${String(fill * 100)}%`,
            top: 17,
            width: 22,
            height: 22,
            marginLeft: -11,
            marginTop: -11,
            borderRadius: 11,
            backgroundColor: '#FFF',
            borderWidth: 2,
            borderColor: GOLD,
          }}
        />
      </View>
      <Text style={{ color: value === 0 ? 'rgba(255,255,255,0.6)' : '#FFF', fontWeight: '800', fontSize: 13, width: 36, textAlign: 'right' }}>
        {value > 0 ? `+${String(value)}` : String(value)}
      </Text>
    </View>
  );
}

/**
 * The Adjust panel (Google Photos style): while it is open it is the ONLY control
 * on the camera screen — the studio hides every rail, bar and pill behind the
 * `adjustOpen` flag and shows the clean picture above this panel, so nothing
 * distracts while grading. Closing it (the cross) brings every control back
 * exactly as it was; nothing about the stream changes either way.
 */
export function AdjustPanel({
  grade,
  onChange,
  onClose,
}: {
  grade: GradeValues;
  onChange: (grade: GradeValues) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const set = (key: keyof GradeValues) => (v: number) => onChange({ ...grade, [key]: v });
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: NAVY,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        borderTopWidth: 1,
        borderColor: 'rgba(255,255,255,0.18)',
        paddingTop: 12,
        paddingHorizontal: 18,
        paddingBottom: insets.bottom + 14,
        paddingLeft: insets.left + 18,
        paddingRight: insets.right + 18,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
        <Ionicons name="options" size={19} color={GOLD} />
        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16, flex: 1, marginLeft: 8 }}>Adjust</Text>
        {!isNeutralGrade(grade) ? (
          <Pressable
            accessibilityLabel="Reset adjustments"
            onPress={() => onChange({ ...DEFAULT_GRADE })}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', opacity: pressed ? 0.7 : 1, marginRight: 10 })}
          >
            <Ionicons name="refresh" size={14} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>Reset</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel="Close adjust"
          onPress={onClose}
          hitSlop={8}
          style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: RED, opacity: pressed ? 0.7 : 1 })}
        >
          <Ionicons name="close" size={19} color="#FFF" />
        </Pressable>
      </View>
      <GradeSlider icon="sunny-outline" label="Exposure" value={grade.exposure} onChange={set('exposure')} />
      <GradeSlider icon="contrast-outline" label="Brightness" value={grade.brightness} onChange={set('brightness')} />
      <GradeSlider icon="contrast" label="Contrast" value={grade.contrast} onChange={set('contrast')} />
      <GradeSlider icon="color-palette-outline" label="Saturation" value={grade.saturation} onChange={set('saturation')} />
      <GradeSlider icon="thermometer-outline" label="Warmth" value={grade.warmth} onChange={set('warmth')} />
    </View>
  );
}
