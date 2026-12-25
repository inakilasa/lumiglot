// The Jellyfin address the user typed (ADR-0017 §1). Shared by the app and the bridge frame, which
// checks it again before every request: https only, no credentials, query or fragment.

const MAX_URL_CHARS = 300;

export type ServerUrlProblem = "empty" | "invalid" | "not-https" | "credentials" | "extra";

export type ServerUrlResult = { ok: true; url: string } | { ok: false; problem: ServerUrlProblem };

/** True only in the e2e build, where the mock server is `http://localhost:<port>`. */
export function isLocalTestHost(url: URL, allowLocalHttp: boolean): boolean {
  return allowLocalHttp && url.protocol === "http:" && url.hostname === "localhost";
}

/**
 * Normalises an address: adds `https://` when no scheme was typed, lower-cases the host (URL does),
 * drops a trailing `/`. Refuses anything that is not plain https with an optional port and path.
 */
export function normaliseServerUrl(typed: string, allowLocalHttp = false): ServerUrlResult {
  const trimmed = typed.trim();
  if (trimmed === "") return { ok: false, problem: "empty" };
  if (trimmed.length > MAX_URL_CHARS) return { ok: false, problem: "invalid" };
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { ok: false, problem: "invalid" };
  }
  if (url.protocol !== "https:" && !isLocalTestHost(url, allowLocalHttp)) {
    return { ok: false, problem: "not-https" };
  }
  if (url.username !== "" || url.password !== "") return { ok: false, problem: "credentials" };
  if (
    url.search !== "" ||
    url.hash !== "" ||
    withScheme.includes("?") ||
    withScheme.includes("#")
  ) {
    return { ok: false, problem: "extra" };
  }
  if (url.hostname === "") return { ok: false, problem: "invalid" };
  const path = url.pathname.replace(/\/+$/, "");
  const normalised = `${url.protocol}//${url.host}${path}`;
  return normalised.length > MAX_URL_CHARS
    ? { ok: false, problem: "invalid" }
    : { ok: true, url: normalised };
}
