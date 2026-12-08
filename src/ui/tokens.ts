/**
 * App colours — light only. There is no dark mode: FAISAL ordered it removed
 * outright (2026-12-08), so the app renders this one palette whatever the
 * phone's system setting says, and `userInterfaceStyle` is pinned to "light"
 * in app.json so the OS chrome agrees. A scorer stands in sunlight, where dark
 * screens wash out; every body-text pair here passes 4.5:1 contrast.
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

export type Colors = typeof light;

/** The app's palettes, for checks that iterate them. There is only the one now. */
export const PALETTES = { light } as const;

/** The one palette, always — the phone's colour scheme is never consulted. */
export function useColors(): Colors {
  return light;
}

export const radius = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 };
export const space = (n: number) => n * 4;
