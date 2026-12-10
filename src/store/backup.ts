import { allMatches, getMatch, importStoredMatches, isUsable, type StoredMatch } from '@/store/matches';
import { allTournaments, importStoredTournaments, isUsableTournament } from '@/store/tournaments';
import type { Tournament as TournamentType } from '@/engine/tournament';

/**
 * Backup: all matches and tournaments as one versioned JSON file, so a lost phone or a
 * cleared app does not lose the whole history. The file only ever carries what is already
 * saved on this phone — no live state, stream keys or account tokens. The remote-join
 * secret (`team.secret`) is stripped from every match on export: a backup shared with
 * anyone must never let them join or score that match, and a restore on another phone
 * must not carry join state that belonged to the old phone.
 *
 * Import is deliberately cautious: every record is validated the same way loading validates
 * it, damaged records are skipped, and a record whose id is already on this phone is never
 * overwritten — a different copy with the same id is reported as a duplicate instead.
 * (FAISAL can change that default later; overwriting silently would be the dangerous one.)
 */
export const BACKUP_KIND = 'cricket-with-moosa-backup';
export const BACKUP_VERSION = 1;

/** A match as it appears in a backup: the remote-join state (`team`) is never exported. */
export type ExportedMatch = Omit<StoredMatch, 'team'>;

export interface BackupData {
  kind: typeof BACKUP_KIND;
  v: typeof BACKUP_VERSION;
  exportedAt: number;
  matches: ExportedMatch[];
  tournaments: TournamentType[];
}

export interface ImportResult {
  importedMatches: number;
  skippedMatches: number;
  duplicateMatches: number;
  importedTournaments: number;
  skippedTournaments: number;
  duplicateTournaments: number;
}

export function exportBackup(): string {
  const data: BackupData = {
    kind: BACKUP_KIND,
    v: BACKUP_VERSION,
    exportedAt: Date.now(),
    matches: allMatches().map((m) => {
      // Strip the remote-join secret (and the join state around it) so a shared backup
      // file can never be used to join or score this match. The copy leaves the
      // in-memory record untouched.
      const copy = { ...m };
      delete copy.team;
      return copy;
    }),
    tournaments: allTournaments(),
  };
  return JSON.stringify(data);
}

/**
 * Imports a backup made by exportBackup(). Throws when the text is not a backup at all
 * (not JSON, wrong kind, or a version this app does not understand) — that is a file
 * problem, not a record problem, so no partial import is reported for it.
 */
export async function importBackup(text: string): Promise<ImportResult> {
  let data: unknown;
  try {
    data = JSON.parse(text) as unknown;
  } catch {
    throw new Error('This is not a backup file.');
  }
  const b = data as Partial<BackupData> | null;
  if (!b || typeof b !== 'object') throw new Error('This is not a backup file.');
  if (b.kind !== BACKUP_KIND) throw new Error('This is not a Cricket with Moosa backup.');
  if (b.v !== BACKUP_VERSION) throw new Error(`Backup version ${String(b.v)} is not supported by this app version.`);
  if (!Array.isArray(b.matches) || !Array.isArray(b.tournaments)) throw new Error('This backup file is damaged.');

  const result: ImportResult = {
    importedMatches: 0,
    skippedMatches: 0,
    duplicateMatches: 0,
    importedTournaments: 0,
    skippedTournaments: 0,
    duplicateTournaments: 0,
  };
  const freshMatches: StoredMatch[] = [];
  const seenMatches = new Set<string>();
  for (const candidate of b.matches) {
    if (!isUsable(candidate)) {
      result.skippedMatches += 1;
      continue;
    }
    const existing = getMatch(candidate.setup.id);
    if (existing || seenMatches.has(candidate.setup.id)) {
      // Same id, same or different content: never overwrite what is already here.
      result.duplicateMatches += 1;
      continue;
    }
    seenMatches.add(candidate.setup.id);
    // Legacy or edited backups can still contain another phone's join state.
    const restored = { ...candidate } as StoredMatch;
    delete restored.team;
    freshMatches.push(restored);
  }
  const freshTournaments: TournamentType[] = [];
  const current = allTournaments();
  for (const candidate of b.tournaments) {
    if (!isUsableTournament(candidate)) {
      result.skippedTournaments += 1;
      continue;
    }
    if (current.some((t) => t.id === candidate.id) || freshTournaments.some((t) => t.id === candidate.id)) {
      result.duplicateTournaments += 1;
      continue;
    }
    freshTournaments.push(candidate);
  }
  if (freshMatches.length > 0) {
    await importStoredMatches(freshMatches);
    result.importedMatches = freshMatches.length;
  }
  if (freshTournaments.length > 0) {
    await importStoredTournaments(freshTournaments);
    result.importedTournaments = freshTournaments.length;
  }
  return result;
}

/** One line for the Settings screen after a restore, e.g. "Added 2 matches, 1 tournament." */
export function describeImport(r: ImportResult): string {
  const parts: string[] = [];
  if (r.importedMatches > 0) parts.push(`Added ${String(r.importedMatches)} ${r.importedMatches === 1 ? 'match' : 'matches'}`);
  if (r.importedTournaments > 0) parts.push(`Added ${String(r.importedTournaments)} ${r.importedTournaments === 1 ? 'tournament' : 'tournaments'}`);
  const skipped = r.skippedMatches + r.skippedTournaments;
  if (skipped > 0) parts.push(`Skipped ${String(skipped)} damaged`);
  const dups = r.duplicateMatches + r.duplicateTournaments;
  if (dups > 0) parts.push(`${String(dups)} already here`);
  if (parts.length === 0) return 'Nothing new in this backup.';
  return `${parts.join(', ')}.`;
}
