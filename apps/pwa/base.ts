/**
 * Public base path of the PWA (e.g. "/lumiglot/" on GitHub Pages). Comes from the PWA_BASE
 * build env; it feeds asset URLs, the manifest scope and the service worker, so reject anything
 * that is not a plain absolute path ending in "/".
 */
export function resolveBase(value: string | undefined): string {
  if (value === undefined || value === "") return "/";
  if (!/^\/(?:[\w-][\w.-]*\/)*$/.test(value) || value.includes("..")) {
    throw new Error(`Invalid PWA_BASE "${value}": expected a path like "/" or "/lumiglot/"`);
  }
  return value;
}
