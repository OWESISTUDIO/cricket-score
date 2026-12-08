import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Text } from './Text';
import { radius, space, useColors } from './tokens';

/**
 * The building blocks of a settings screen, kept plain and consistent: a titled group of rows,
 * each row with a small coloured icon, a title, an optional line under it, and on the right a
 * value, a switch, a segmented choice or a chevron.
 */

export function Group({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: space(6) }}>
      {title ? <Text style={{ color: c.text, fontSize: 13, fontWeight: '800', letterSpacing: 1.2, marginBottom: space(2), marginLeft: space(1) }}>{title.toUpperCase()}</Text> : null}
      <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>{children}</View>
      {footer ? <Text style={{ color: c.text, fontSize: 12, marginTop: space(2), marginHorizontal: space(1), lineHeight: 17 }}>{footer}</Text> : null}
    </View>
  );
}

/** A coloured rounded square with a white icon, the row's mark. */
export function RowIcon({ name, colour }: { name: keyof typeof Ionicons.glyphMap; colour?: string }) {
  const c = useColors();
  return (
    <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: colour ?? c.primary, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={18} color="#FFFFFF" />
    </View>
  );
}

export function Row({
  icon,
  colour,
  title,
  sub,
  right,
  value,
  onPress,
  first,
  below,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  colour?: string;
  title: string;
  sub?: string;
  /** Anything on the right: a switch, a button. */
  right?: ReactNode;
  /** A short current value shown before the chevron. */
  value?: string;
  onPress?: () => void;
  /** The first row in a group has no line above it. */
  first?: boolean;
  /** Something full-width under the title (e.g. a segmented choice). */
  below?: ReactNode;
}) {
  const c = useColors();
  const body = (
    <View style={{ paddingHorizontal: space(4), paddingVertical: 14, gap: below ? 12 : 0, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <RowIcon name={icon} {...(colour ? { colour } : {})} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontWeight: '600', fontSize: 15, color: c.text }}>{title}</Text>
          {sub ? <Text style={{ color: c.text, fontSize: 12, marginTop: 2 }}>{sub}</Text> : null}
        </View>
        {value ? <Text style={{ color: c.text, fontSize: 14, flexShrink: 1 }}>{value}</Text> : null}
        {right}
        {onPress && !right ? <Ionicons name="chevron-forward" size={18} color={c.text} /> : null}
      </View>
      {below ? <View style={{ marginLeft: 44 }}>{below}</View> : null}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => ({ backgroundColor: pressed ? c.surface2 : 'transparent' })}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** An on/off switch in the app's red. */
export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return <Switch value={value} onValueChange={onChange} trackColor={{ false: c.line, true: c.primary }} thumbColor="#FFFFFF" ios_backgroundColor={c.line} />;
}

/**
 * Two or three choices in one track; the chosen one is solid red with white text.
 * Segments are sized BY their labels, never by a fixed width — a fixed-width track is what
 * squeezed "Chhota / Normal / Bara" into "Ch… / No… / Ba…" on a narrow phone (FAISAL's
 * Pixel 8). In a row's right slot the track hugs its labels; with `fill` (use it in a row's
 * `below` slot) the track takes the full width and the segments share it equally, which is
 * the pattern for three options or long labels: there is always room, at any phone width.
 */
export function Choices<T extends string>({ value, options, onChange, disabled, fill }: { value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean; fill?: boolean }) {
  const c = useColors();
  const longest = options.reduce((n, [, label]) => Math.max(n, label.length), 0);
  // A long label in a shared full-width track steps one size down rather than truncating.
  const fontSize = fill && options.length >= 3 && longest > 6 ? 12 : 13;
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.surface2, borderRadius: 12, padding: 3, opacity: disabled ? 0.5 : 1, alignSelf: fill ? 'stretch' : 'flex-start' }}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable accessibilityLabel={label}
            key={v}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(v)}
            style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 9, backgroundColor: on ? c.primary : 'transparent', ...(fill ? { flex: 1 } : { paddingHorizontal: 13 }) }}
          >
            <Text style={{ color: on ? '#FFFFFF' : c.text, fontWeight: on ? '700' : '500', fontSize }} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A small action pill on the right of a row: "Connect" / "Remove". */
export function RowButton({ label, onPress, tone = 'primary' }: { label: string; onPress: () => void; tone?: 'primary' | 'plain' }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: tone === 'primary' ? c.primary : c.surface2, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ color: tone === 'primary' ? '#FFFFFF' : c.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}
