import { Platform, Text as RNText, StyleSheet, TextInput as RNTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';

/**
 * The app's text: Poppins at the weight asked for. Custom fonts on Android come one family per
 * weight (fontWeight alone would fake-bold the regular face), so the weight picks the family
 * here. Text that names its own family (the condensed TV face) is left alone.
 */
const FAMILY: Record<string, string> = {
  '100': 'Poppins_400Regular',
  '200': 'Poppins_400Regular',
  '300': 'Poppins_400Regular',
  '400': 'Poppins_400Regular',
  normal: 'Poppins_400Regular',
  '500': 'Poppins_500Medium',
  '600': 'Poppins_600SemiBold',
  '700': 'Poppins_700Bold',
  bold: 'Poppins_700Bold',
  '800': 'Poppins_800ExtraBold',
  '900': 'Poppins_800ExtraBold',
};
const ITALIC = new Set(['Poppins_400Regular', 'Poppins_700Bold', 'Poppins_800ExtraBold']);

export function familyFor(style: Readonly<Partial<TextStyle>> | null | undefined): TextStyle | null {
  if (!style || style.fontFamily) return null;
  let family = FAMILY[String(style.fontWeight ?? '400')] ?? 'Poppins_400Regular';
  if (style.fontStyle === 'italic' && ITALIC.has(family)) family = `${family}_Italic`;
  // The web understands weight with any family; Android must not fake it on top of the face.
  return Platform.OS === 'web' ? { fontFamily: family } : { fontFamily: family, fontWeight: 'normal', fontStyle: 'normal' };
}

export function Text({ style, ...rest }: TextProps) {
  const extra = familyFor(StyleSheet.flatten(style));
  return <RNText {...rest} style={extra ? [style, extra] : style} />;
}

export function TextInput({ style, ...rest }: TextInputProps) {
  const extra = familyFor(StyleSheet.flatten(style));
  return <RNTextInput {...rest} style={extra ? [style, extra] : style} />;
}
