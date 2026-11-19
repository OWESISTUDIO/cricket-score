import { Platform } from 'react-native';

/**
 * The condensed face TV graphics use. Android ships Roboto Condensed as 'sans-serif-condensed'
 * (the same face the stream painter uses); the web falls back through common condensed faces.
 */
export const CONDENSED = Platform.select<string | undefined>({
  android: 'sans-serif-condensed',
  web: "'Roboto Condensed', 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif",
  default: undefined,
});

/** Digits that do not jump about as the score changes. */
export const TABULAR = { fontVariant: ['tabular-nums' as const] };
