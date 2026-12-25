/**
 * Only one tab of this browser counts watch time: the first to ask holds a Web Lock until it
 * stops. Returns the release function, or null when another tab already counts. Browsers
 * without Web Locks count anyway (two tabs open on the same film could then count twice).
 */
export async function tryExclusive(name: string, attempts = 3): Promise<(() => void) | null> {
  // A lock freed a moment ago (pause then resume in the same tab) may still be draining: ask again.
  for (let i = 0; i < attempts; i++) {
    const got = await requestOnce(name);
    if (got !== null) return got;
    if (i < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

function requestOnce(name: string): Promise<(() => void) | null> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (locks === undefined) return Promise.resolve(() => undefined);
  return new Promise((resolve) => {
    locks
      .request(name, { ifAvailable: true }, (lock) => {
        if (lock === null) {
          resolve(null);
          return undefined;
        }
        return new Promise<void>((release) => resolve(() => release()));
      })
      .catch(() => resolve(() => undefined));
  });
}
