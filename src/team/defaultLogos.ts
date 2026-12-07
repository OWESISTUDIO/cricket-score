import { defaultLogoKey, sanitizeLogoUrl, type DefaultLogoKey } from '@/team/teamLogo';

/**
 * The built-in team logos, bundled with the app (the Create Team wizard offers them
 * next to the gallery picker). A team stores only the marker — `default:lion` —
 * (see `teamLogo.ts`); this module is the one place that turns a stored logo value
 * into something an `Image` can render: the bundled asset for a marker, or `{ uri }`
 * for a gallery-picked local image. Kept apart from `teamLogo.ts` so the store and
 * the sync checks never pull image assets into their module graph.
 */
const SOURCES: Record<DefaultLogoKey, number> = {
  lion: require('../../assets/images/logo-default-lion.png') as number,
  eagle: require('../../assets/images/logo-default-eagle.png') as number,
  crown: require('../../assets/images/logo-default-crown.png') as number,
  star: require('../../assets/images/logo-default-star.png') as number,
  tiger: require('../../assets/images/logo-default-tiger.png') as number,
  falcon: require('../../assets/images/logo-default-falcon.png') as number,
  wolf: require('../../assets/images/logo-default-wolf.png') as number,
  bull: require('../../assets/images/logo-default-bull.png') as number,
  panther: require('../../assets/images/logo-default-panther.png') as number,
  stallion: require('../../assets/images/logo-default-stallion.png') as number,
  cobra: require('../../assets/images/logo-default-cobra.png') as number,
  phoenix: require('../../assets/images/logo-default-phoenix.png') as number,
};

/** The bundled asset for a built-in logo marker, or undefined when the value is not one. */
export function defaultLogoSource(value: unknown): number | undefined {
  const key = defaultLogoKey(value);
  return key ? SOURCES[key] : undefined;
}

/**
 * An `Image` source for any stored logo value: the bundled asset for a built-in
 * logo, `{ uri }` for a gallery-picked local image, or undefined when there is no
 * usable logo (callers fall back to the coloured initials, as always).
 */
export function logoImageSource(value: unknown): number | { uri: string } | undefined {
  const bundled = defaultLogoSource(value);
  if (bundled !== undefined) return bundled;
  const uri = sanitizeLogoUrl(value);
  return uri ? { uri } : undefined;
}
