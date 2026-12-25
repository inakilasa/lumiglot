/** WebCrypto calls not finished yet. They run on other threads: a busy machine takes longer. */
let cryptoInFlight = 0;
let counting = false;

/** Counts the crypto calls from now on (call it before the sessions under test start), so `settle` waits for them, not for luck. */
export function countCrypto(): void {
  if (counting) return;
  counting = true;
  const subtle = globalThis.crypto.subtle;
  const calls = subtle as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  for (const name of [
    "generateKey",
    "importKey",
    "exportKey",
    "deriveBits",
    "deriveKey",
    "digest",
    "sign",
    "verify",
    "encrypt",
    "decrypt",
  ]) {
    const original = calls[name];
    if (!original) continue;
    const done = () => {
      cryptoInFlight--;
    };
    calls[name] = (...args) => {
      cryptoInFlight++;
      const work = original.apply(subtle, args);
      work.then(done, done);
      return work;
    };
  }
}

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Lets every queued promise, microtask and crypto call run (sessions handle frames asynchronously). */
export async function settle(rounds = 30): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await nextTask();
    while (cryptoInFlight > 0) await nextTask();
  }
}
