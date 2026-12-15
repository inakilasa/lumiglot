// Template provider: copy this folder to `src/<your-provider>/` and follow
// .claude/skills/add-subtitle-provider/SKILL.md. It talks to a fictional API (api.example.org).
import type {
  ProviderCtx,
  SubtitleCandidate,
  SubtitleProvider,
  SubtitleQuery,
} from "@lumiglot/core";
import { z } from "zod";

const HOST = "api.example.org";
const PROVIDER_ID = "example";

// 1. Describe the provider's JSON with zod: only the fields you use, with sane limits.
const searchResponseSchema = z.object({
  results: z
    .array(
      z.object({
        file_id: z.number().int().positive(),
        language: z.string().max(16),
        release: z.string().max(300),
        format: z.enum(["srt", "vtt"]),
        fps: z.number().positive().optional(),
        download_count: z.number().int().nonnegative().optional(),
        hearing_impaired: z.boolean().optional(),
      }),
    )
    .max(200),
});

type SearchResult = z.infer<typeof searchResponseSchema>["results"][number];

// 2. Map the provider's shape to Lumiglot's SubtitleCandidate.
function toCandidate(result: SearchResult): SubtitleCandidate {
  return {
    providerId: PROVIDER_ID,
    id: String(result.file_id),
    lang: result.language,
    release: result.release,
    format: result.format,
    ...(result.fps === undefined ? {} : { fps: result.fps }),
    ...(result.download_count === undefined ? {} : { downloads: result.download_count }),
    ...(result.hearing_impaired === undefined ? {} : { hearingImpaired: result.hearing_impaired }),
  };
}

function searchUrl(query: SubtitleQuery): string {
  const params = new URLSearchParams({ lang: query.lang });
  if (query.imdbId) params.set("imdb_id", query.imdbId);
  if (query.season !== undefined) params.set("season", String(query.season));
  if (query.episode !== undefined) params.set("episode", String(query.episode));
  return `https://${HOST}/v1/subtitles?${params}`;
}

// 3. Implement the interface. Use only `ctx` for network and secrets.
export const exampleProvider: SubtitleProvider = {
  id: PROVIDER_ID,
  displayName: "Example (template)",
  hosts: [HOST],
  secrets: ["apiKey"],
  termsUrl: "https://example.org/terms",

  // Read secrets while building the request: a missing key fails before any network call.
  async search(query: SubtitleQuery, ctx: ProviderCtx) {
    const response = await ctx.requestJson(
      {
        url: searchUrl(query),
        headers: { "Api-Key": ctx.getSecret("apiKey") },
        maxBytes: 512 * 1024,
      },
      searchResponseSchema,
    );
    return response.results.map(toCandidate);
  },

  async download(candidate: SubtitleCandidate, ctx: ProviderCtx) {
    const url = `https://${HOST}/v1/files/${encodeURIComponent(candidate.id)}`;
    return ctx.requestText({ url, headers: { "Api-Key": ctx.getSecret("apiKey") } });
  },
};
