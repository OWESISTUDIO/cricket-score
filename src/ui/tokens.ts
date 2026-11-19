import { useColorScheme } from 'react-native';

/**
 * App colours. Light is the default outdoors: a scorer stands in sunlight, where dark screens
 * wash out. Both palettes keep body text above 4.5:1 contrast.
 */
const light = {
  // Warm off-white page, near-white glass cards, black text, brand red, a purple accent —
  // measured from the reference screens. Red is a shade deeper than the screens' #F0122A so
  // white text on it and red text on its tint both pass 4.5:1 in sunlight.
  bg: '#F7F5EF',
  surface: '#FFFFFF',
  surface2: '#F0EFEA',
  line: '#E4E2DB',
  text: '#0C0C0C',
  muted: '#5C5C58',
  primary: '#D10F25',
  primarySoft: '#FCE8EA',
  onPrimary: '#FFFFFF',
  accent: '#6528CF',
  accentSoft: '#EFE7FD',
  danger: '#B0101F',
  dangerSoft: '#FBE4E6',
  info: '#2563A8',
  infoSoft: '#E1EBF7',
  four: '#2563A8',
  six: '#6528CF',
  /** Background gradient end, glass cards and their edge, the LIVE red, soft shadows. */
  bg2: '#E9E9E6',
  glass: 'rgba(255,255,255,0.74)',
  glassEdge: 'rgba(255,255,255,0.95)',
  live: '#F0122A',
  shadow: 'rgba(20,20,20,0.08)',
  /** Primary button gradient (top → bottom) and the dark ball chip. */
  primaryTop: '#F01E36',
  primaryBottom: '#C60C24',
  slate: '#363C4E',
  good: '#1E9E68',
  goodSoft: '#DAF5E8',
};

const dark: typeof light = {
  bg: '#0E0F12',
  surface: '#17191E',
  surface2: '#1F2228',
  line: '#2A2E36',
  text: '#F2F2F0',
  muted: '#A3A6AD',
  primary: '#FF5468',
  primarySoft: '#3A1418',
  onPrimary: '#1A0004',
  accent: '#B79BFF',
  accentSoft: '#271D3D',
  danger: '#FF6B6B',
  dangerSoft: '#3A1A1A',
  info: '#6FA8E8',
  infoSoft: '#16263A',
  four: '#6FA8E8',
  six: '#B79BFF',
  bg2: '#16171C',
  glass: 'rgba(30,32,38,0.78)',
  glassEdge: 'rgba(255,255,255,0.08)',
  live: '#FF4D5E',
  shadow: 'rgba(0,0,0,0.35)',
  primaryTop: '#FF6175',
  primaryBottom: '#E23A50',
  slate: '#3A4152',
  good: '#4CD39A',
  goodSoft: '#173326',
};

export type Colors = typeof light;

/** Both palettes, for checks that need every colour (contrast tests). */
export const PALETTES = { light, dark } as const;

/** The app is white (light) by choice, whatever the phone's own setting; dark stays for later. */
export const FORCE_LIGHT = true;

export function useColors(): Colors {
  const scheme = useColorScheme();
  return !FORCE_LIGHT && scheme === 'dark' ? dark : light;
}

export const radius = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 };
export const space = (n: number) => n * 4;
