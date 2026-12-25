import { rendezvousRoomId } from "../pairing/code.js";
import { EntererSession } from "../pairing/enterer.js";
import { type EphemeralFactory, webEphemeral } from "../pairing/keys.js";
import { PAIRING_TIMES, type PairingState } from "../pairing/session.js";
import { ShowerSession } from "../pairing/shower.js";
import { PairingHub } from "./pairing-hub.js";
import { seededBytes } from "./sim-device.js";

/** WebCrypto calls not finished yet. They run on other threads: a busy machine takes longer. */
let cryptoInFlight = 0;
let counting = false;

/** Counts the crypto calls of the sessions under test, so `settle` waits for them, not for luck. */
function countCrypto(): void {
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

export class FakeClock {
  now = 1_000_000;
  readonly read = () => this.now;
}

export interface Recorder {
  states: PairingState[];
  /** What `onDone` got (null until then). */
  secret: Uint8Array | null;
  /** How many times the shower was asked for the room secret. */
  secretAsks: number;
}
export type Side<S> = Recorder & { session: S };

export interface KitOptions {
  hub?: PairingHub;
  clock?: FakeClock;
  seed?: number;
  ephemeral?: EphemeralFactory;
  roomSecret?: Uint8Array;
  code?: string;
}
type Full = Required<Omit<KitOptions, "code">>;

function common(options: Full, rec: Recorder) {
  countCrypto();
  return {
    transport: options.hub,
    now: options.clock.read,
    ephemeral: options.ephemeral,
    random: seededBytes(options.seed),
    onChange: (state: PairingState) => void rec.states.push(state),
    onDone: (secret: Uint8Array) => {
      rec.secret = secret;
    },
  };
}

export function showerOn(room: string, options: Full): Side<ShowerSession> {
  const rec: Recorder = { states: [], secret: null, secretAsks: 0 };
  const session = new ShowerSession(room, {
    ...common(options, rec),
    roomSecret: () => {
      rec.secretAsks++;
      return options.roomSecret;
    },
  });
  return Object.assign(rec, { session });
}

export function entererOn(room: string, options: Full): Side<EntererSession> {
  const rec: Recorder = { states: [], secret: null, secretAsks: 0 };
  return Object.assign(rec, { session: new EntererSession(room, common(options, rec)) });
}

/** A shower and an enterer on the same code, started (not yet connected: call `settle`). */
export async function codePair(options: KitOptions = {}) {
  const full: Full = {
    hub: options.hub ?? new PairingHub(),
    clock: options.clock ?? new FakeClock(),
    ephemeral: options.ephemeral ?? webEphemeral,
    roomSecret: options.roomSecret ?? Uint8Array.from({ length: 32 }, (_, i) => i + 1),
    seed: options.seed ?? 7,
  };
  const room = await rendezvousRoomId(options.code ?? "4821773050");
  const shower = showerOn(room, full);
  const enterer = entererOn(room, { ...full, seed: full.seed + 1 });
  shower.session.start();
  await settle();
  enterer.session.start();
  await settle();
  /** Advance the clock by `ms` in one-second ticks, as the app does. */
  const run = async (ms: number, ...extra: Array<{ session: { tick(): void } }>) => {
    for (let t = 0; t < ms; t += 1_000) {
      full.clock.now += 1_000;
      for (const side of [shower, enterer, ...extra]) side.session.tick();
      await settle(10);
    }
  };
  // The shower announces every two seconds: a device that joins later hears it then.
  await run(PAIRING_TIMES.resendMs);
  return { ...full, room, shower, enterer, run };
}

/** The message types the hub carried, in order (for "nothing secret before yes" checks). */
export function typesSent(hub: PairingHub): string[] {
  return hub.sent.map(({ text }) => (JSON.parse(text) as { t: string }).t);
}
