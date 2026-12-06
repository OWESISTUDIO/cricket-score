import type { MatchSetup, TeamSetup } from '@/engine/types';

/**
 * Team logos, gallery-only.
 *
 * `logoUrl` on a team used to be any pasted image URL. It is now only ever a local
 * image the scorer picked from the device gallery (see `logoPicker.ts`): a file the
 * app copied into its own folder (`file://…/team-logos/…`), a gallery `content://`
 * URI on Android, or a `blob:` / `data:image/` URI on web. A remote `http(s)` URL
 * must never be stored, published, or fetched from a logo — a spoofed live snapshot
 * must not make a viewer's phone fetch an arbitrary URL, and a logo must not phone
 * home to a server the scorer never chose.
 *
 * Everything that reads a logo goes through `sanitizeLogoUrl` first, so a legacy
 * match (or a hostile snapshot) carrying a remote URL simply shows no logo: the
 * coloured initials/dot fallback, never a network fetch.
 */

/** A `data:` logo from the web picker can be long; anything past this is not a logo. */
const MAX_LOGO_URL_LENGTH = 2_000_000;

/** The only logo value the app ever shows: a gallery-picked local image, or nothing. */
export function sanitizeLogoUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const uri = value.trim();
  if (!uri || uri.length > MAX_LOGO_URL_LENGTH) return undefined;
  if (
    uri.startsWith('content://') ||
    uri.startsWith('ph://') ||
    uri.startsWith('blob:') ||
    uri.startsWith('data:image/')
  ) {
    return uri;
  }
  // A local file only: `file:///path` (or localhost). `file://some-host/path` is a
  // network reference, not a file on this phone, so it is not a logo.
  if (uri.startsWith('file://')) {
    const rest = uri.slice('file://'.length);
    if (rest.startsWith('/') || rest.startsWith('localhost/')) return uri;
  }
  return undefined;
}

export function isLocalLogoUrl(value: unknown): boolean {
  return sanitizeLogoUrl(value) !== undefined;
}

/** A copy of the team with a remote (or otherwise unusable) logo dropped. */
export function sanitizedTeam<T extends TeamSetup>(team: T): T {
  const logo = sanitizeLogoUrl(team.logoUrl);
  if (logo === team.logoUrl) return team;
  const next = { ...team };
  if (logo) next.logoUrl = logo;
  else delete next.logoUrl;
  return next;
}

/** A copy of the setup with every team's logo sanitised (see `sanitizedTeam`). */
export function sanitizedSetup(setup: MatchSetup): MatchSetup {
  return { ...setup, teams: [sanitizedTeam(setup.teams[0]), sanitizedTeam(setup.teams[1])] };
}

/** Drops remote logos from a setup in place (stored matches, incoming snapshots). */
export function sanitizeSetupLogos(setup: MatchSetup): void {
  for (const team of setup.teams) {
    const logo = sanitizeLogoUrl(team.logoUrl);
    if (logo) team.logoUrl = logo;
    else delete team.logoUrl;
  }
}
