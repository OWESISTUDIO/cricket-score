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
export type Layout =
  | 'bar'
  | 'pills'
  | 'ticker'
  | 'corner'
  | 'angled'
  | 'glass'
  | 'split'
  | 'stack'
  | 'minimal'
  | 'tab'
  | 'ribbon'
  | 'neonline'
  | 'blocks'
  | 'badge'
  | 'bug'
  | 'lowerthird'
  | 'gradient'
  | 'tvbug'
  | 'probug'
  | 'glassleague'
  | 'grand'
  | 'psl';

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
    // TV score bug: a white bar, round team badges at each end, a black centre block for
    // team v team and the score, and an orange line under it for the chase (target / need /
    // required rate) or the rates and partnership in the first innings.
    id: 'tv-bug',
    name: 'TV Bug',
    shape: 'sharp',
    layout: 'tvbug',
    palette: { bg: '#FFFFFF', panel: '#F1F2F4', text: '#111318', muted: '#5D6675', accent: '#FF7A00', four: '#0A66C2', six: '#7B3FE4', wicket: '#D93025' },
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
  {
    id: 'glass',
    name: 'Glass',
    shape: 'soft',
    layout: 'glass',
    palette: { bg: 'rgba(12,18,32,0.62)', panel: 'rgba(255,255,255,0.10)', text: '#FFFFFF', muted: '#C7D0E0', accent: '#5CE1E6', four: '#3D8BFD', six: '#B76BFF', wicket: '#FF5C5C' },
  },
  {
    id: 'split',
    name: 'Split',
    shape: 'sharp',
    layout: 'split',
    palette: { bg: '#111318', panel: '#1E2128', text: '#FFFFFF', muted: '#A3A9B6', accent: '#FFC93C', four: '#2F80ED', six: '#9B51E0', wicket: '#EB5757' },
  },
  {
    id: 'stack',
    name: 'Stack',
    shape: 'soft',
    layout: 'stack',
    palette: { bg: '#0B1F3A', panel: '#13305A', text: '#FFFFFF', muted: '#9DB4D6', accent: '#FFD166', four: '#4CC9F0', six: '#F72585', wicket: '#EF476F' },
  },
  {
    id: 'minimal',
    name: 'Minimal',
    shape: 'pill',
    layout: 'minimal',
    palette: { bg: 'rgba(0,0,0,0.55)', panel: 'rgba(255,255,255,0.12)', text: '#FFFFFF', muted: '#D0D0D0', accent: '#FFFFFF', four: '#3D8BFD', six: '#B76BFF', wicket: '#FF5C5C' },
  },
  {
    id: 'tab',
    name: 'Tab',
    shape: 'soft',
    layout: 'tab',
    palette: { bg: '#141414', panel: '#262626', text: '#FFFFFF', muted: '#A6A6A6', accent: '#FF4D4D', four: '#2D9CDB', six: '#BB6BD9', wicket: '#EB5757' },
  },
  {
    id: 'ribbon',
    name: 'Gold Ribbon',
    shape: 'sharp',
    layout: 'ribbon',
    palette: { bg: '#1A1205', panel: '#2B1F0A', text: '#FFF7E0', muted: '#D8C38E', accent: '#E8B400', four: '#3FA9F5', six: '#C77DFF', wicket: '#FF5B5B' },
  },
  {
    id: 'neonline',
    name: 'Neon Line',
    shape: 'soft',
    layout: 'neonline',
    palette: { bg: '#05060A', panel: '#0F1220', text: '#E9FBFF', muted: '#86A3B8', accent: '#00F0FF', four: '#00B8FF', six: '#FF3DCB', wicket: '#FF4D4D' },
  },
  {
    id: 'blocks',
    name: 'Blocks',
    shape: 'sharp',
    layout: 'blocks',
    palette: { bg: '#1B1B1F', panel: '#2A2A31', text: '#FFFFFF', muted: '#A9A9B5', accent: '#FF7A00', four: '#2F80ED', six: '#9B51E0', wicket: '#EB5757' },
  },
  {
    id: 'badge',
    name: 'Badge',
    shape: 'pill',
    layout: 'badge',
    palette: { bg: '#0E1B33', panel: '#182A4D', text: '#FFFFFF', muted: '#A4B5D6', accent: '#FFC93C', four: '#4C9AFF', six: '#B58CFF', wicket: '#FF6B6B' },
  },
  {
    id: 'bug',
    name: 'Score Bug',
    shape: 'soft',
    layout: 'bug',
    palette: { bg: '#121212', panel: '#1F1F1F', text: '#FFFFFF', muted: '#A0A0A0', accent: '#2EE07A', four: '#2D9CDB', six: '#BB6BD9', wicket: '#EB5757' },
  },
  {
    id: 'lowerthird',
    name: 'Lower Third',
    shape: 'sharp',
    layout: 'lowerthird',
    palette: { bg: '#FFFFFF', panel: '#E8ECF3', text: '#101B3A', muted: '#5D6675', accent: '#D10F25', four: '#0A66C2', six: '#7B3FE4', wicket: '#D93025' },
  },
  {
    id: 'gradient',
    name: 'Pro Gradient',
    shape: 'soft',
    layout: 'gradient',
    palette: { bg: '#1D0B3A', panel: '#3A1670', text: '#FFFFFF', muted: '#C9B8EA', accent: '#FFB800', four: '#38B6FF', six: '#FF5DA2', wicket: '#FF5757' },
  },
  {
    id: 'glass-light',
    name: 'Frost',
    shape: 'pill',
    layout: 'glass',
    palette: { bg: 'rgba(255,255,255,0.80)', panel: 'rgba(16,27,58,0.08)', text: '#101B3A', muted: '#4A5568', accent: '#D10F25', four: '#0A66C2', six: '#7B3FE4', wicket: '#D93025' },
  },
  {
    // Pro Bug (FAISAL's pick, 2026-12-07): a compact bug at the bottom-left that leaves the
    // pitch clear — the batting side's colour block, a navy batters segment, the bowler and
    // this over, a thin gold line on top and the rates as chips underneath. Panel is the
    // this-over ball colour (#22335C in the design); the bowler segment's deeper navy is a
    // fixed part of the layout, drawn by the renderers.
    id: 'pro-bug',
    name: 'Pro Bug',
    shape: 'sharp',
    layout: 'probug',
    palette: { bg: '#101B3A', panel: '#22335C', text: '#FFFFFF', muted: '#9FB0C9', accent: '#FFC93C', four: '#2563A8', six: '#7E3FD8', wicket: '#D7263D' },
  },
  {
    // Glass League (FAISAL's pick, 2026-12-07): one full-width dark-glass bar, rounded, with
    // ringed team discs at both ends, a huge score, and the rates and match title as pills
    // along the bottom. Kept deliberately slim: the renderers trim the vertical padding so
    // the bar hugs its content. Panel is the pills' translucent white.
    id: 'glass-league',
    name: 'Glass League',
    shape: 'soft',
    layout: 'glassleague',
    palette: { bg: 'rgba(9,15,33,0.78)', panel: 'rgba(255,255,255,0.09)', text: '#FFFFFF', muted: '#9FB0C9', accent: '#FFC93C', four: '#2563A8', six: '#B76BFF', wicket: '#FF5C5C' },
  },
  {
    // Grand Broadcast (FAISAL's pick, 2026-12-07): the full TV strap, edge to edge in two
    // tiers — a match strip (both teams, the title and venue, a red rule under it) over the
    // play tier (big score and overs, batters, bowler, this over, the rates).
    id: 'grand',
    name: 'Grand Broadcast',
    shape: 'sharp',
    layout: 'grand',
    palette: { bg: '#0D1730', panel: '#131F42', text: '#FFFFFF', muted: '#9FB0C9', accent: '#FFC93C', four: '#2563A8', six: '#7E3FD8', wicket: '#D7263D' },
  },
  {
    // PSL (FAISAL's pick, 2026-12-07; v2 rebuilt faithful to his HK v PZ photo after he
    // rejected v1's flat rectangle): a rounded, glossy bar in the batting side's own
    // colour — fixture, the big score and the circled P in the bar — closed at both ends
    // by shield badges taller than the bar, the two batsmen in dark pills hanging below
    // it, and a navy block on the right with a slanted title tab, the target, the bowler
    // and this over as outlined boxes. The palette's bg is that navy block; the bright
    // bar itself takes the batting team's colour, as on TV (the lime in his photo is
    // the batting side's colour, not the design's).
    id: 'psl',
    name: 'PSL',
    shape: 'sharp',
    layout: 'psl',
    palette: { bg: '#0B1B3F', panel: '#12295C', text: '#FFFFFF', muted: '#9FB0C9', accent: '#FFC93C', four: '#2563A8', six: '#7E3FD8', wicket: '#D7263D' },
  },
];

/** Colour themes that can go on any design (the design keeps its shape). */
export const PALETTES: { id: string; name: string; palette: Palette }[] = [
  { id: 'navy', name: 'Navy Gold', palette: { bg: '#0A1430', panel: '#15244B', text: '#FFFFFF', muted: '#A7B4D4', accent: '#F4C430', four: '#1A6FD1', six: '#7E3FD8', wicket: '#D7263D' } },
  { id: 'midnight', name: 'Midnight', palette: { bg: '#0B0B0F', panel: '#1A1A22', text: '#FFFFFF', muted: '#9C9CAD', accent: '#FFFFFF', four: '#3D8BFD', six: '#B76BFF', wicket: '#FF5C5C' } },
  { id: 'forest', name: 'Forest', palette: { bg: '#0E2A1F', panel: '#174332', text: '#F1F8F4', muted: '#9CC3AE', accent: '#7ED957', four: '#3FA9F5', six: '#F2C94C', wicket: '#FF6B5B' } },
  { id: 'royal', name: 'Royal', palette: { bg: '#1D0B3A', panel: '#3A1670', text: '#FFFFFF', muted: '#C9B8EA', accent: '#FFB800', four: '#38B6FF', six: '#FF5DA2', wicket: '#FF5757' } },
  { id: 'crimson', name: 'Crimson', palette: { bg: '#3A0712', panel: '#5C0E1F', text: '#FFFFFF', muted: '#E3A9B5', accent: '#FFC93C', four: '#4FC3F7', six: '#FFD54F', wicket: '#FF8A80' } },
  { id: 'ocean', name: 'Ocean', palette: { bg: '#062A3D', panel: '#0B4462', text: '#FFFFFF', muted: '#9CC9DE', accent: '#4DE8C2', four: '#4CC9F0', six: '#F72585', wicket: '#EF476F' } },
  { id: 'sunset', name: 'Sunset', palette: { bg: '#2B1330', panel: '#43204A', text: '#FFF5F2', muted: '#D7AFC4', accent: '#FF8A4C', four: '#4FC3F7', six: '#FFD54F', wicket: '#FF5370' } },
  { id: 'desert', name: 'Desert', palette: { bg: '#3B2A1A', panel: '#56402A', text: '#FFF8EE', muted: '#D9C2A3', accent: '#F2A65A', four: '#6FC3DF', six: '#F7D35C', wicket: '#E8604C' } },
  { id: 'white', name: 'Clean White', palette: { bg: '#FFFFFF', panel: '#EEF1F5', text: '#14181F', muted: '#5D6675', accent: '#D10F25', four: '#0A66C2', six: '#7B3FE4', wicket: '#D93025' } },
  { id: 'neon', name: 'Neon', palette: { bg: '#05060A', panel: '#12142A', text: '#E9FBFF', muted: '#86A3B8', accent: '#00F0FF', four: '#00B8FF', six: '#FF3DCB', wicket: '#FF4D4D' } },
  { id: 'steel', name: 'Steel', palette: { bg: '#2B2F36', panel: '#3B414B', text: '#FFFFFF', muted: '#B5BCC8', accent: '#FF7A00', four: '#2F80ED', six: '#9B51E0', wicket: '#EB5757' } },
  { id: 'rose', name: 'Rose', palette: { bg: '#3A0A2A', panel: '#5A1442', text: '#FFFFFF', muted: '#E3A9CC', accent: '#FF9ECD', four: '#7FB8FF', six: '#FFD166', wicket: '#FF5C5C' } },
];

/**
 * A design id may carry a colour theme: "split|ocean" is the Split design in Ocean colours.
 * Older ids (no theme) keep their own colours.
 */
export function designById(id: string | undefined): Design {
  const [base, theme] = (id ?? '').split('|');
  const d = DESIGNS.find((x) => x.id === base) ?? (DESIGNS[0] as Design);
  const pal = theme ? PALETTES.find((x) => x.id === theme) : undefined;
  return pal ? { ...d, palette: pal.palette } : d;
}

/** The two halves of a design id. */
export function designParts(id: string | undefined): { style: string; theme: string | null } {
  const [style, theme] = (id ?? '').split('|');
  return { style: style || (DESIGNS[0]?.id ?? 'broadcast'), theme: theme || null };
}

export const joinDesign = (style: string, theme: string | null): string => (theme ? `${style}|${theme}` : style);

/** Team colours people can pick from; free hex is allowed too. */
export const TEAM_COLOURS = [
  '#D62828', '#F77F00', '#FCBF49', '#2A9D8F', '#118AB2', '#073B4C',
  '#6A4C93', '#D93036', '#38B000', '#0077B6', '#FF006E', '#3A0CA3',
  '#C9A227',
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

function hexToHslParts(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslPartsToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`.toUpperCase();
}

/**
 * A shade of a colour, shifted in lightness by `dl` (HSL points, −1…1): negative deepens,
 * positive lifts. The broadcast cards derive every band and row from the one team colour
 * this way, so whatever colour a team picked drives its panels. Lightness is clamped to
 * 0.08…0.92 so a shade never lands on pure black or white and text stays readable.
 * A colour that is not a 6-digit hex comes back unchanged.
 */
export function shadeHex(hex: string, dl: number): string {
  const hsl = hexToHslParts(hex);
  if (!hsl) return hex;
  const [h, s, l] = hsl;
  return hslPartsToHex(h, s, Math.min(0.92, Math.max(0.08, l + dl)));
}

/**
 * A team colour made broadcast-bold for the PSL bar (FAISAL, 2026-12-08: with a
 * pale stored colour the bar rendered almost white next to the real PSL bar's
 * saturated lime): the hue is untouched, saturation is raised to at least 0.52
 * (a true grey stays grey — there is no hue to saturate), and lightness is
 * pulled into the 0.40…0.56 band where a glossy bar reads rich and the ink
 * (readableOn) still lands clearly. This is a RENDER-time transform only —
 * the team's stored colour is never rewritten — and the native ScorePainter
 * and the web canvas carry the identical math, so all three bars agree.
 */
export function broadcastColour(hex: string): string {
  const hsl = hexToHslParts(hex);
  if (!hsl) return hex;
  const [h, s, l] = hsl;
  const sat = s < 0.08 ? s : Math.min(1, Math.max(s, 0.52));
  const lig = Math.min(0.56, Math.max(0.4, l));
  return hslPartsToHex(h, sat, lig);
}
