import { gzipSync } from "node:zlib";

/** Gzip bytes of JavaScript an entry page loads before it is usable (docs/ARCHITECTURE.md). */
export const INITIAL_JS_BUDGET_BYTES = 250 * 1024;

/** Chunks the entry fetches by itself right at start-up (not on a person's action). */
const BOOT_CHUNKS = [/^assets\/workbox-window[^/]*\.js$/];

export type ChunkSource = (path: string) => string | undefined;

const toPath = (specifier: string, from: string): string => {
  const parts = from.split("/").slice(0, -1);
  for (const piece of specifier.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece !== ".") parts.push(piece);
  }
  return parts.join("/");
};

/** Scripts and module preloads the HTML names (paths relative to dist/). */
export function htmlScripts(html: string, base = "/"): string[] {
  const found = [...html.matchAll(/<(?:script|link)\b[^>]*>/gi)]
    .map((tag) => tag[0])
    .filter((tag) => /<script\b[^>]*type="module"|rel="modulepreload"/i.test(tag))
    .map((tag) => /(?:src|href)="([^"]+)"/i.exec(tag)?.[1])
    .filter((url): url is string => url !== undefined);
  return found.map((url) => (url.startsWith(base) ? url.slice(base.length) : url));
}

/** Static imports of a built chunk: `import…from"./x.js"`, `import"./x.js"` and `export…from`. */
export function staticImports(code: string, path: string): string[] {
  const out = new Set<string>();
  for (const m of code.matchAll(
    /(?:^|[;}\s])(?:import|export)\b[^;()`'"]*?(?:from\s*)?["'`](\.{1,2}\/[^"'`]+\.js)["'`]/g,
  )) {
    if (m[1]) out.add(toPath(m[1], path));
  }
  return [...out];
}

/** The entry's closure over static imports, plus the chunks it fetches by itself at start-up. */
export function initialChunks(
  html: string,
  read: ChunkSource,
  allPaths: string[],
  base = "/",
): string[] {
  const seen = new Set<string>();
  const queue = htmlScripts(html, base);
  for (const path of allPaths) if (BOOT_CHUNKS.some((p) => p.test(path))) queue.push(path);
  for (let path = queue.pop(); path !== undefined; path = queue.pop()) {
    if (seen.has(path)) continue;
    const code = read(path);
    if (code === undefined) throw new Error(`The page needs ${path}, which is not in the build`);
    seen.add(path);
    queue.push(...staticImports(code, path));
  }
  return [...seen].sort();
}

export const gzipBytes = (code: string): number => gzipSync(code, { level: 9 }).length;

export interface BudgetReport {
  readonly chunks: { path: string; gzip: number }[];
  readonly totalGzip: number;
  readonly ok: boolean;
}

export function measure(
  html: string,
  read: ChunkSource,
  allPaths: string[],
  options: { budget?: number; base?: string } = {},
): BudgetReport {
  const { budget = INITIAL_JS_BUDGET_BYTES, base = "/" } = options;
  const chunks = initialChunks(html, read, allPaths, base).map((path) => ({
    path,
    gzip: gzipBytes(read(path) ?? ""),
  }));
  const totalGzip = chunks.reduce((sum, chunk) => sum + chunk.gzip, 0);
  return { chunks, totalGzip, ok: totalGzip <= budget };
}
