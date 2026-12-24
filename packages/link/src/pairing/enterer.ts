import { fromBase64Url, toBase64Url } from "../base64url.js";
import { commitment, derivePairingKeys, type EphemeralKey, sameBytes } from "./keys.js";
import type { PairingMessage, PairingMessageOf } from "./messages.js";
import { PAIRING_TIMES, type PairingDeps, RendezvousSession } from "./session.js";

export interface EntererDeps extends PairingDeps {
  /** Called once, after this user said yes and the other device's sealed secret opened. */
  onDone: (secret: Uint8Array) => void;
}

/**
 * The device where the code was typed. It answers the first commitment it sees with its
 * ephemeral key (never before: the shower must commit first), checks the reveal against the
 * commitment, and takes the room secret only after its own user's "yes".
 */
export class EntererSession extends RendezvousSession {
  readonly #deps: EntererDeps;
  #key: EphemeralKey | null = null;
  #commit: string | null = null;
  #showerKey: Uint8Array | null = null;
  #doneMac: string | null = null;

  constructor(room: string, deps: EntererDeps) {
    super(room, deps);
    this.#deps = deps;
  }

  protected async prepare(): Promise<void> {
    this.#key = await this.deps.ephemeral();
  }

  protected async handle(message: PairingMessage): Promise<void> {
    switch (message.t) {
      case "commit":
        return this.#onCommit(message);
      case "reveal":
        return this.#onReveal(message);
      case "confirm":
        return this.#onConfirm(message);
      case "secret":
        return this.#onSecret(message);
      case "abort":
        return this.abortFrom(message);
      default:
        // Another device sends a key or a "done": a third device uses this code.
        this.crowdedBy(message.from);
    }
  }

  protected async resend(): Promise<void> {
    const peer = this.peerId;
    if (!peer) return;
    if (!this.#showerKey) return this.#sendKey(peer);
    if (this.state.phase === "comparing" && this.state.confirmedHere) await this.#sendConfirm();
  }

  protected async confirmed(): Promise<void> {
    await this.#sendConfirm();
  }

  protected override noAnswer(elapsedMs: number): boolean {
    return this.peerId === null && elapsedMs >= PAIRING_TIMES.noAnswerMs;
  }

  #onCommit(message: PairingMessageOf<"commit">): void {
    if (this.peerId === null) {
      if (this.state.phase !== "waiting") return;
      this.peerId = message.from;
      this.#commit = message.c;
      this.#sendKey(message.from);
      return;
    }
    // The same shower keeps announcing; a different announcement means two showers.
    if (message.from !== this.peerId || message.c !== this.#commit) this.crowdedBy(message.from);
  }

  #sendKey(peer: string): void {
    if (!this.#key) return;
    this.send({ t: "key", from: this.myId, to: peer, pk: toBase64Url(this.#key.publicKey) });
  }

  async #onReveal(message: PairingMessageOf<"reveal">): Promise<void> {
    const pk = fromBase64Url(message.pk);
    if (!this.#fromPeer(message) || !pk || !this.#key || !this.#commit) return;
    if (this.#showerKey) {
      if (!sameBytes(pk, this.#showerKey)) this.fail("tampered");
      return;
    }
    const expected = await commitment(this.room, message.from, pk);
    if (expected !== this.#commit || sameBytes(pk, this.#key.publicKey)) {
      return this.fail("tampered");
    }
    this.#showerKey = pk;
    const shared = await this.#key.agree(pk);
    const keys =
      shared &&
      (await derivePairingKeys(shared, {
        room: this.room,
        showerId: message.from,
        entererId: this.myId,
        commit: this.#commit,
        showerKey: pk,
        entererKey: this.#key.publicKey,
      }));
    if (!keys) return this.fail("tampered");
    if (!this.running) return; // left while the keys were derived
    this.keys = keys;
    this.comparing(keys.digits);
  }

  async #onConfirm(message: PairingMessageOf<"confirm">): Promise<void> {
    if (!this.#fromPeer(message) || !this.keys || this.state.phase !== "comparing") return;
    if (!(await this.keys.verify("confirm shower", message.mac))) return this.fail("tampered");
    if (!this.state.confirmedThere) this.set({ ...this.state, confirmedThere: true });
  }

  async #onSecret(message: PairingMessageOf<"secret">): Promise<void> {
    if (!this.#fromPeer(message)) return;
    if (this.state.phase === "done") return this.#sendDone(); // our "done" was lost
    const { keys, state } = this;
    // The shower seals only after our "yes": a secret before it breaks the protocol.
    if (!keys || state.phase !== "comparing" || !state.confirmedHere) {
      return this.fail("tampered");
    }
    const secret = await keys.open(message.box);
    if (secret?.length !== 32) return this.fail("tampered");
    this.#doneMac = await keys.mac("done enterer");
    this.keys = null;
    if (!this.finish()) return; // left (disposed) while the box was opening
    this.#sendDone();
    this.#deps.onDone(secret);
  }

  protected override lingering(): void {
    this.#sendDone();
  }

  #sendDone(): void {
    if (this.peerId && this.#doneMac) {
      this.send({ t: "done", from: this.myId, to: this.peerId, mac: this.#doneMac });
    }
  }

  async #sendConfirm(): Promise<void> {
    if (!this.keys || !this.peerId) return;
    const mac = await this.keys.mac("confirm enterer");
    this.send({ t: "confirm", from: this.myId, to: this.peerId, mac });
  }

  #fromPeer(message: { from: string; to: string }): boolean {
    return message.from === this.peerId && message.to === this.myId;
  }
}
