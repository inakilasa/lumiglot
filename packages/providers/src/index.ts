// Public API of @lumiglot/providers: the registry of built-in providers.
// Register new providers here (see .claude/skills/add-subtitle-provider/SKILL.md).
import type { CatalogProvider, SubtitleProvider } from "@lumiglot/core";
import { createOpenSubtitlesProvider } from "./opensubtitles";
import { tmdbProvider } from "./tmdb";

export {
  guessLanguage,
  MAX_UPLOAD_BYTES,
  type ManualTrack,
  readSubtitleUpload,
  UploadError,
  type UploadErrorCode,
  type UploadLike,
} from "./manual";
export {
  createOpenSubtitlesProvider,
  DEFAULT_RELAY_URL,
  type OpenSubtitlesProvider,
} from "./opensubtitles";
export { tokenExpiry } from "./opensubtitles/jwt";
export { catalogImageUrl, type ImageWidth } from "./tmdb/images";
export { tmdbProvider };

export const subtitleProviders: readonly SubtitleProvider[] = [createOpenSubtitlesProvider()];
export const catalogProviders: readonly CatalogProvider[] = [tmdbProvider];
