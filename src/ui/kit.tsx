import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { readableOn } from '@/design/themes';
import { radius, space, useColors } from './tokens';

/** Page frame: safe area, background, optional scroll, comfortable width on big screens. */
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const c = useColors();
  const inner = <View style={styles.page}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['bottom', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: space(5) }}>
      <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>{children}</Text>
      {sub ? <Text style={{ color: c.muted, fontSize: 15, marginTop: 4 }}>{sub}</Text> : null}
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: space(4) }, style]}>
      {children}
    </View>
  );
}

type Tone = 'primary' | 'secondary' | 'danger' | 'ghost';

/**
 * A button that cannot be double-tapped into a double action: while its async handler runs it
 * shows a spinner and ignores further taps.
 */
export function Button({
  title,
  onPress,
  tone = 'primary',
  disabled,
  icon,
  style,
}: {
  title: string;
  onPress: () => unknown;
  tone?: Tone;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const bg = { primary: c.primary, secondary: c.surface, danger: c.danger, ghost: 'transparent' }[tone];
  const fg = { primary: c.onPrimary, secondary: c.text, danger: readableOn(c.danger), ghost: c.primary }[tone];
  const off = disabled === true || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={() => {
        const r = onPress();
        if (r instanceof Promise) {
          setBusy(true);
          void r.finally(() => setBusy(false));
        }
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: tone === 'secondary' ? c.line : 'transparent', opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon}
      <Text style={{ color: fg, fontSize: 16, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  error,
  ...input
}: TextInputProps & { label: string; error?: string | undefined }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: space(4) }}>
      <Label>{label}</Label>
      <TextInput
        placeholderTextColor={c.muted}
        {...input}
        style={[
          styles.input,
          { backgroundColor: c.surface, color: c.text, borderColor: error ? c.danger : c.line },
          input.style,
        ]}
      />
      {error ? <Text style={{ color: c.danger, fontSize: 13, marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

/** A row of choices where exactly one is selected. */
export function Choice<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 9,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: on ? c.primary : c.line,
              backgroundColor: on ? c.primarySoft : c.surface,
            }}
          >
            <Text style={{ color: on ? c.primary : c.text, fontWeight: on ? '700' : '500' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Empty list: what belongs here and the one action that fills it. */
export function Empty({ emoji, title, text, action }: { emoji: string; title: string; text: string; action?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', paddingVertical: space(10), paddingHorizontal: space(6) }}>
      <Text style={{ fontSize: 44, marginBottom: 12 }}>{emoji}</Text>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      <Text style={{ color: c.muted, fontSize: 14, marginTop: 6, textAlign: 'center', lineHeight: 20 }}>{text}</Text>
      {action ? <View style={{ marginTop: space(5) }}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', padding: space(5) },
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space(5),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  input: { minHeight: 50, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, fontSize: 16 },
});
