// A Map that forgets its oldest entries beyond a size (M7d-T1): session memory must not grow.
const DEFAULT_MAX = 24;

export function createBoundedMap<V>(max = DEFAULT_MAX) {
  const entries = new Map<string, V>();
  return {
    get(key: string): V | undefined {
      const hit = entries.get(key);
      if (hit === undefined) return undefined;
      entries.delete(key);
      entries.set(key, hit);
      return hit;
    },
    set(key: string, value: V): void {
      entries.delete(key);
      entries.set(key, value);
      while (entries.size > max) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
    },
    clear: () => entries.clear(),
  };
}
