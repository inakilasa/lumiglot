import { fromBase64Url, toBase64Url } from "../base64url.js";
import { commitment, derivePairingKeys, type EphemeralKey, sameBytes } from "./keys.js";
import type { PairingMessage, PairingMessageOf } from "./messages.js";
import { type PairingDeps, RendezvousSession } from "./session.js";

export interface ShowerDeps extends PairingDeps {
  /**
   * The room secret to hand over (32 bytes): this device's current one, or a new one. Asked
   * for only once both users confirmed, so a new secret never exists before that.
   */
  roomSecret: () => Uint8Array;
  /** Called once, after the other device said it has the secret. */
  onDone: (secret: Uint8Array) => void;
}

/**
 * The device that shows the code. It commits to its ephemeral key, keeps announcing the
 * commitment (so a third device that uses the code is seen), takes the first enterer's key,
 * reveals, and seals the room secret only after its own user's "yes" and a valid "yes" from
 * the other side.
 */
export class ShowerSession extends RendezvousSession {
  readonly #deps: ShowerDeps;
  #key: EphemeralKey | null = null;
  #commit = "";
  #peerKey: Uint8Array | null = null;
  #peerConfirmed = false;
  #secret: Uint8Array | null = null;
  #box: string | null = null;

  constructor(room: string, deps: ShowerDeps) {
    super(room, deps);
    this.#deps = deps;
  }

  protected async prepare(): Promise<void> {
    this.#key = await this.deps.ephemeral();
    this.#commit = await commitment(this.room, this.myId, this.#key.publicKey);
  }

  protected async handle(message: PairingMessage): Promise<void> {
    switch (message.t) {
      case "key":
        return this.#onKey(message);
      case "confirm":
        return this.#onConfirm(message);
      case "done":
        return this.#onDone(message);
      case "abort":
        return this.abortFrom(message);
      default:
        // Another device announces or reveals for this code: someone else is in the room.
        this.crowdedBy(message.from);
    }
  }

  protected async resend(): Promise<void> {
    this.send({ t: "commit", from: this.myId, c: this.#commit });
    const peer = this.peerId;
    if (!peer || this.state.phase !== "comparing" || !this.state.confirmedHere) return;
    if (this.#box) this.send({ t: "secret", from: this.myId, to: peer, box: this.#box });
    else await this.#sendConfirm(peer);
  }

  protected async confirmed(): Promise<void> {
    if (this.peerId) await this.#sendConfirm(this.peerId);
    await this.#maybeSeal();
  }

  async #onKey(message: PairingMessageOf<"key">): Promise<void> {
    const pk = fromBase64Url(message.pk);
    if (message.to !== this.myId || !pk) return; // another pairing, or an old one
    if (this.peerId !== null) {
      // The same enterer repeats itself until it gets the reveal; anyone else is a crowd.
      if (message.from !== this.peerId || !this.#peerKey || !sameBytes(pk, this.#peerKey)) {
        this.crowdedBy(message.from);
      } else this.#reveal();
      return;
    }
    if (this.state.phase !== "waiting" || !this.#key) return;
    this.peerId = message.from;
    this.#peerKey = pk;
    const shared = await this.#key.agree(pk);
    const keys =
      shared &&
      (await derivePairingKeys(shared, {
        room: this.room,
        showerId: this.myId,
        entererId: message.from,
        commit: this.#commit,
        showerKey: this.#key.publicKey,
        entererKey: pk,
      }));
    if (!keys) return this.fail("tampered");
    if (!this.running) return; // left while the keys were derived
    this.keys = keys;
    this.#reveal();
    this.comparing(keys.digits);
  }

  #reveal(): void {
    if (!this.peerId || !this.#key) return;
    const pk = toBase64Url(this.#key.publicKey);
    this.send({ t: "reveal", from: this.myId, to: this.peerId, pk });
  }

  async #onConfirm(message: PairingMessageOf<"confirm">): Promise<void> {
    if (!this.#fromPeer(message) || !this.keys || this.state.phase !== "comparing") return;
    if (!(await this.keys.verify("confirm enterer", message.mac))) return this.fail("tampered");
    this.#peerConfirmed = true;
    if (!this.state.confirmedThere) this.set({ ...this.state, confirmedThere: true });
    await this.#maybeSeal();
  }

  async #maybeSeal(): Promise<void> {
    const { state, keys, peerId } = this;
    if (state.phase !== "comparing" || !state.confirmedHere || !this.#peerConfirmed) return;
    if (!keys || !peerId || this.#box) return;
    this.#secret = this.#deps.roomSecret();
    this.#box = await keys.seal(this.#secret);
    if (!this.running) return;
    this.send({ t: "secret", from: this.myId, to: peerId, box: this.#box });
  }

  protected override shared(): boolean {
    return this.#box !== null;
  }

  async #onDone(message: PairingMessageOf<"done">): Promise<void> {
    if (!this.#fromPeer(message) || !this.keys || !this.#secret) return;
    if (!(await this.keys.verify("done enterer", message.mac))) return this.fail("tampered");
    const secret = this.#secret;
    this.#secret = null;
    this.keys = null;
    if (this.finish()) this.#deps.onDone(secret);
  }

  async #sendConfirm(peer: string): Promise<void> {
    if (!this.keys) return;
    const mac = await this.keys.mac("confirm shower");
    this.send({ t: "confirm", from: this.myId, to: peer, mac });
  }

  #fromPeer(message: { from: string; to: string }): boolean {
    return message.from === this.peerId && message.to === this.myId;
  }
}
