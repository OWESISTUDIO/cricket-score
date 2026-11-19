import { useColorScheme } from 'react-native';

/**
 * App colours. Light is the default outdoors: a scorer stands in sunlight, where dark screens
 * wash out. Both palettes keep body text above 4.5:1 contrast.
 */
const light = {
  bg: '#F3F5F2',
  surface: '#FFFFFF',
  surface2: '#EEF2EC',
  line: '#DCE3D8',
  text: '#13201A',
  muted: '#56645C',
  primary: '#1B7046',
  primarySoft: '#DDEFE4',
  onPrimary: '#FFFFFF',
  accent: '#8A5A14',
  accentSoft: '#F8ECD6',
  danger: '#B23A27',
  dangerSoft: '#F9E1DC',
  info: '#2563A8',
  infoSoft: '#DFEAF6',
  four: '#2563A8',
  six: '#7C3AED',
  /** Background gradient end, glass cards and their edge, the LIVE red, soft shadows. */
  bg2: '#E3ECE6',
  glass: 'rgba(255,255,255,0.78)',
  glassEdge: 'rgba(255,255,255,0.95)',
  live: '#D62839',
  shadow: 'rgba(16,40,28,0.10)',
};

const dark: typeof light = {
  bg: '#0C1411',
  surface: '#141F1A',
  surface2: '#1B2923',
  line: '#26372F',
  text: '#ECF3EE',
  muted: '#9AAEA3',
  primary: '#4CC58A',
  primarySoft: '#183327',
  onPrimary: '#06140D',
  accent: '#E8B04E',
  accentSoft: '#33281A',
  danger: '#F07A66',
  dangerSoft: '#3A1E19',
  info: '#6FA8E8',
  infoSoft: '#16263A',
  four: '#6FA8E8',
  six: '#A98BFA',
  bg2: '#0A1A2E',
  glass: 'rgba(22,36,52,0.78)',
  glassEdge: 'rgba(255,255,255,0.08)',
  live: '#FF5A67',
  shadow: 'rgba(0,0,0,0.35)',
};

export type Colors = typeof light;

/** Both palettes, for checks that need every colour (contrast tests). */
export const PALETTES = { light, dark } as const;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

export const radius = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 };
export const space = (n: number) => n * 4;
