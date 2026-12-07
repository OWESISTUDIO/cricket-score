import { isAppOwnedPath, isJoinedVideoFor, plainPath } from '@/engine/storage';

/**
 * The file-system side of match-video storage: statting and deleting the recording
 * files the store points at. Everything here is best-effort per file — a missing
 * file or a failed delete never fails the caller — and a file is only ever deleted
 * when it sits under this app's own directories (see isAppOwnedPath), so a stored
 * path can never be talked into deleting the gallery or another app's files.
 *
 * Both native modules are loaded lazily, the way the rest of the app loads
 * expo-file-system: a static import would drag react-native into every module that
 * touches the store, tests included.
 */

/** app.json's android.package, for when the app config cannot be read. */
const FALLBACK_PACKAGE = 'com.owesistudio.cricketwithmoosa';

/** The stored path as the file system wants it: a file:// URI. */
export function fileUri(path: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return path; // already a URI (file://, content://, …)
  return `file://${path}`;
}

type LegacyFs = typeof import('expo-file-system/legacy');

async function legacyFs(): Promise<LegacyFs | null> {
  try {
    return await import('expo-file-system/legacy');
  } catch {
    return null;
  }
}

async function packageName(): Promise<string> {
  try {
    const Constants = (await import('expo-constants')).default;
    return Constants.expoConfig?.android?.package ?? FALLBACK_PACKAGE;
  } catch {
    return FALLBACK_PACKAGE;
  }
}

/** Real sizes of the given files; files that are gone (or unreadable) are simply absent. */
export async function videoFileSizes(paths: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const FS = await legacyFs();
  if (!FS) return out;
  await Promise.all(
    [...new Set(paths)].map(async (p) => {
      try {
        const info = await FS.getInfoAsync(fileUri(p));
        if (info.exists && typeof info.size === 'number') out.set(p, info.size);
      } catch {
        // A file that cannot be read counts as missing, never as an error.
      }
    }),
  );
  return out;
}

/** The cache directory as a plain path ('' when the platform does not report one). */
export async function cacheDirectoryPath(): Promise<string> {
  const FS = await legacyFs();
  return FS?.cacheDirectory ? plainPath(FS.cacheDirectory) : '';
}

/** Whether a file is really there (a stored recording may have been removed outside the app). */
export async function videoFileExists(path: string): Promise<boolean> {
  const FS = await legacyFs();
  if (!FS) return false;
  try {
    const info = await FS.getInfoAsync(fileUri(path));
    return info.exists;
  } catch {
    return false;
  }
}

/**
 * Deletes the joined whole-match videos cached for a match (the files Watch, Share
 * and Download make from its pieces). They are found by name in the cache directory,
 * whatever stamp they carry, and go through the same app-owned guard as recordings.
 */
export async function deleteJoinedVideos(matchId: string): Promise<void> {
  const FS = await legacyFs();
  if (!FS?.cacheDirectory) return;
  try {
    const names = await FS.readDirectoryAsync(FS.cacheDirectory);
    const mine = names.filter((n) => isJoinedVideoFor(n, matchId)).map((n) => `${FS.cacheDirectory ?? ''}${n}`);
    await deleteVideoFiles(mine);
  } catch {
    // An unreadable cache directory leaves nothing to sweep; the recordings are what matter.
  }
}

/** Deletes the given recording files, each best-effort, app-owned files only. */
export async function deleteVideoFiles(paths: readonly string[]): Promise<void> {
  const FS = await legacyFs();
  if (!FS) return;
  const roots = [FS.documentDirectory ?? '', FS.cacheDirectory ?? ''];
  const pkg = await packageName();
  await Promise.all(
    [...new Set(paths)].map(async (p) => {
      if (!isAppOwnedPath(p, pkg, roots)) return;
      try {
        await FS.deleteAsync(fileUri(p), { idempotent: true });
      } catch {
        // Already gone (or never writable) is fine: the record is what matters.
      }
    }),
  );
}
