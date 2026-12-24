// M6-T1: add the learner's-language track to a saved track and store the aligned pair.
import {
  nativeTrackSchema,
  type RankedCandidate,
  type StoredTrack,
  type SubtitleCandidate,
} from "@lumiglot/core";
import { readSubtitleUpload, type UploadLike } from "@lumiglot/providers";
import { pairNativeTrack, parseSubtitles } from "@lumiglot/subtitles";
import { studyDb } from "../data/db";
import { contextFor, openSubtitles } from "../settings/access";
import { type FetchedTrack, findTracks, type Selection } from "./flow";

/** Native tracks are found like any other; the first ranked candidate is the suggested one. */
export function findNativeTracks(
  selection: Selection,
  nativeLang: string,
): Promise<RankedCandidate[]> {
  return findTracks(selection, nativeLang);
}

async function attach(
  track: StoredTrack,
  lang: string,
  source: { provider: string; ref: string },
  cues: StoredTrack["cues"],
): Promise<StoredTrack> {
  const native = pairNativeTrack(track.cues, cues, { lang, source }, Date.now());
  const parsed = nativeTrackSchema.parse(native);
  // Only the native line is written: the row may have changed since `track` was read.
  const updated = await studyDb().tracks.update(track.id, { native: parsed });
  if (updated === 0) await studyDb().tracks.put({ ...track, native: parsed });
  return { ...track, native: parsed };
}

/** Attach cues already fetched (the automatic native pick) to the saved study track. */
export function attachFetchedNative(
  track: StoredTrack,
  fetched: FetchedTrack,
): Promise<StoredTrack> {
  return attach(track, fetched.lang, fetched.source, fetched.cues);
}

export async function downloadNativeTrack(track: StoredTrack, candidate: SubtitleCandidate) {
  const text = await openSubtitles.download(candidate, await contextFor(openSubtitles));
  const { cues } = parseSubtitles(text);
  return attach(track, candidate.lang, { provider: candidate.providerId, ref: candidate.id }, cues);
}

export async function uploadNativeTrack(track: StoredTrack, file: UploadLike, nativeLang: string) {
  const parsed = await readSubtitleUpload(file);
  return attach(
    track,
    parsed.lang ?? nativeLang,
    { provider: "manual", ref: parsed.fileName },
    parsed.cues,
  );
}
