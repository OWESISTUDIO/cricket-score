import { fullVideoPlan, joinedVideoName, mainPieces, piecesStamp, type VideoCarrier } from '@/engine/storage';
import { cacheDirectoryPath, videoFileExists } from './videoFiles';

/**
 * One playable file for a match's whole main recording — what the Videos screen
 * watches, saves to the gallery and shares:
 *
 * - Exactly one closed main piece: the piece itself. No copy, no join.
 * - Several pieces: joined once into the cache with the same native cutter
 *   (makeHighlightsMany) and the same main-pieces-only plan saveFullVideo uses,
 *   under a name stamped by the piece set — an unchanged set reuses the file,
 *   a set that gained a piece joins again under a new name. The cache is the
 *   right home for it: it is a working copy, not another keeper, and deleting
 *   the match's videos sweeps it by name (deleteJoinedVideos).
 *
 * The clean pieces never take part: they are an internal source for replays
 * and highlights, not a video anyone watches. Throws when there is nothing
 * playable (no finished main piece, or the file has gone) — the caller shows
 * the message.
 */
export async function playableMatchVideo(m: VideoCarrier): Promise<string> {
  const pieces = mainPieces(m);
  const only = pieces.length === 1 ? pieces[0] : undefined;
  if (only) {
    if (!(await videoFileExists(only.path))) throw new Error('The recording file is no longer on this phone.');
    return only.path;
  }
  if (!pieces.length) throw new Error('No finished recording to play yet.');
  const dir = await cacheDirectoryPath();
  if (!dir) throw new Error('No cache folder on this phone.');
  const out = `${dir}/${joinedVideoName(m.setup.id, piecesStamp(m))}`;
  if (await videoFileExists(out)) return out;
  const { makeHighlightsMany } = await import('../../modules/live-studio');
  return makeHighlightsMany(fullVideoPlan(m), out);
}
