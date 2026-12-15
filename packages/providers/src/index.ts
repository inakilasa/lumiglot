// Public API of @lumiglot/providers: the registry of built-in providers.
// Register new providers here (see .claude/skills/add-subtitle-provider/SKILL.md).
import type { CatalogProvider, SubtitleProvider } from "@lumiglot/core";
import { tmdbProvider } from "./tmdb";

export { tmdbProvider };

export const subtitleProviders: readonly SubtitleProvider[] = [];
export const catalogProviders: readonly CatalogProvider[] = [tmdbProvider];
