/**
 * Only one tab of this browser counts watch time: the first to ask holds a Web Lock until it
 * stops. Returns the release function, or null when another tab already counts. Browsers
 * without Web Locks count anyway (two tabs open on the same film could then count twice).
 */
export function tryExclusive(name: string): Promise<(() => void) | null> {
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
