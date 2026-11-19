/**
 * Scoreboard designs. A design decides shape and mood; colours come from the design's palette
 * unless a team has chosen its own. Every colour pair here keeps text readable on its
 * background (checked by eye against WCAG AA at the sizes used).
 */
export interface Palette {
  /** Main surface of the scoreboard. */
  bg: string;
  /** Raised strip (team name, over balls). */
  panel: string;
  text: string;
  muted: string;
  accent: string;
  /** Colour flashed for a four, a six and a wicket. */
  four: string;
  six: string;
  wicket: string;
}

/**
 * How the scoreboard is built, not just coloured: one long bar, floating capsules, a two-row
 * TV ticker, a compact corner box, or slanted sport segments.
 */
export type Layout = 'bar' | 'pills' | 'ticker' | 'corner' | 'angled';

export interface Design {
  id: string;
  name: string;
  /** Corner style of the overlay bar. */
  shape: 'pill' | 'sharp' | 'soft';
  layout: Layout;
  palette: Palette;
}

export const DESIGNS: Design[] = [
  {
    // TV-style default: deep navy, gold for what matters, sharp edges.
    id: 'broadcast',
    name: 'Broadcast',
    shape: 'sharp',
    layout: 'bar',
    palette: { bg: '#0A1430', panel: '#15244B', text: '#FFFFFF', muted: '#A7B4D4', accent: '#F4C430', four: '#1A6FD1', six: '#7E3FD8', wicket: '#D7263D' },
  },
  {
    id: 'stadium',
    name: 'Floating',
    shape: 'pill',
    layout: 'pills',
    palette: { bg: '#0F1B2D', panel: '#1B2B44', text: '#F4F7FB', muted: '#9FB0C8', accent: '#F5B829', four: '#2F80ED', six: '#9B51E0', wicket: '#EB5757' },
  },
  {
    id: 'green-park',
    name: 'TV Ticker',
    shape: 'sharp',
    layout: 'ticker',
    palette: { bg: '#0E2A1F', panel: '#174332', text: '#F1F8F4', muted: '#9CC3AE', accent: '#7ED957', four: '#3FA9F5', six: '#F2C94C', wicket: '#FF6B5B' },
  },
  {
    id: 'sunset',
    name: 'Sport',
    shape: 'sharp',
    layout: 'angled',
    palette: { bg: '#2B1330', panel: '#43204A', text: '#FFF5F2', muted: '#D7AFC4', accent: '#FF8A4C', four: '#4FC3F7', six: '#FFD54F', wicket: '#FF5370' },
  },
  {
    id: 'clean-white',
    name: 'Corner',
    shape: 'soft',
    layout: 'corner',
    palette: { bg: '#FFFFFF', panel: '#EEF1F5', text: '#14181F', muted: '#5D6675', accent: '#0A66C2', four: '#0A66C2', six: '#7B3FE4', wicket: '#D93025' },
  },
  {
    id: 'night-neon',
    name: 'Neon Pills',
    shape: 'pill',
    layout: 'pills',
    palette: { bg: '#07070C', panel: '#14141F', text: '#F2F2FF', muted: '#9A9AB8', accent: '#00E5A8', four: '#00B8FF', six: '#FF3DCB', wicket: '#FF4D4D' },
  },
  {
    id: 'desert',
    name: 'Desert Sport',
    shape: 'sharp',
    layout: 'angled',
    palette: { bg: '#3B2A1A', panel: '#56402A', text: '#FFF8EE', muted: '#D9C2A3', accent: '#F2A65A', four: '#6FC3DF', six: '#F7D35C', wicket: '#E8604C' },
  },
];

export function designById(id: string | undefined): Design {
  return DESIGNS.find((d) => d.id === id) ?? (DESIGNS[0] as Design);
}

/** Team colours people can pick from; free hex is allowed too. */
export const TEAM_COLOURS = [
  '#D62828', '#F77F00', '#FCBF49', '#2A9D8F', '#118AB2', '#073B4C',
  '#6A4C93', '#D93036', '#38B000', '#0077B6', '#FF006E', '#3A0CA3',
];

/** Picks black or white text for a background so a chosen team colour is always readable. */
export function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) return '#FFFFFF';
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Whichever of near-black and white contrasts more (WCAG). A fixed brightness cut sent white
  // text onto mid colours like orange (2.6:1) where black reads at 7:1.
  const onWhite = 1.05 / (luminance + 0.05);
  const onBlack = (luminance + 0.05) / (0.0056 + 0.05); // #111111
  return onBlack >= onWhite ? '#111111' : '#FFFFFF';
}
