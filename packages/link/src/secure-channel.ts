import { fromBase64Url, toBase64Url } from "./base64url.js";
import { type DecodeError, decodeMessage, encodeMessage } from "./codec.js";
import { open, type RoomKeys, seal } from "./crypto.js";
import { type FrameError, frameAad, parseFrame } from "./frame.js";
import { PROTOCOL_VERSION } from "./limits.js";
import type { Message } from "./protocol.js";
import { ReplayWindow } from "./replay-window.js";

/** Sender sessions remembered at once; the oldest is forgotten first. */
const MAX_PEER_SESSIONS = 16;

export type OpenError = FrameError | DecodeError | "own-frame" | "bad-tag" | "replay";
export type Opened =
  | { ok: true; from: string; session: string; seq: number; message: Message }
  | { ok: false; error: OpenError };

interface PeerSession {
  key: Promise<CryptoKey>;
  window: ReplayWindow;
}

/**
 * Encrypts outgoing messages and authenticates, de-duplicates and decodes incoming frames.
 * One instance per local session: a new session (app start, reconnection) = new id = new key,
 * so the sequence number (the nonce) restarts safely at 0.
 */
export class SecureChannel {
  readonly #keys: RoomKeys;
  readonly deviceId: string;
  readonly sessionId: string;
  readonly #ownKey: Promise<CryptoKey>;
  readonly #peers = new Map<string, PeerSession>();
  readonly #isLive: (deviceId: string, session: string) => boolean;
  #seq = 0;

  /**
   * `isLive` tells which sender sessions must never lose their replay window: a relay that
   * replays authentic frames of many old sessions could otherwise evict a live one.
   */
  constructor(
    keys: RoomKeys,
    deviceId: string,
    sessionId: string,
    isLive: (deviceId: string, session: string) => boolean = () => false,
  ) {
    this.#isLive = isLive;
    this.#keys = keys;
    this.deviceId = deviceId;
    this.sessionId = sessionId;
    this.#ownKey = keys.sessionKey(deviceId, sessionId);
  }

  async seal(message: Message): Promise<string> {
    const n = this.#seq++;
    const header = { v: PROTOCOL_VERSION, from: this.deviceId, s: this.sessionId, n };
    const aad = frameAad(this.#keys.roomId, header);
    const ciphertext = await seal(await this.#ownKey, n, aad, encodeMessage(message));
    return JSON.stringify({ ...header, c: toBase64Url(ciphertext) });
  }

  /** Never throws: anything wrong in an untrusted frame becomes a reason. */
  async open(text: string): Promise<Opened> {
    const parsed = parseFrame(text);
    if (!parsed.ok) return parsed;
    const { frame } = parsed;
    if (frame.from === this.deviceId) return { ok: false, error: "own-frame" };
    const ciphertext = fromBase64Url(frame.c);
    if (!ciphertext) return { ok: false, error: "invalid" };
    const id = `${frame.from}.${frame.s}`; // ids are base64url: "." cannot occur in them
    const peer = this.#peers.get(id) ?? newPeerSession(this.#keys, frame.from, frame.s);
    let plaintext: string | null;
    try {
      plaintext = await open(
        await peer.key,
        frame.n,
        frameAad(this.#keys.roomId, frame),
        ciphertext,
      );
    } catch {
      plaintext = null;
    }
    if (plaintext === null) return { ok: false, error: "bad-tag" };
    const stored = this.#remember(id, peer);
    if (!stored.window.accept(frame.n)) return { ok: false, error: "replay" };
    const decoded = decodeMessage(plaintext);
    if (!decoded.ok) return decoded;
    const { from, s: session, n: seq } = frame;
    return { ok: true, from, session, seq, message: decoded.message };
  }

  /** Only authenticated sessions are stored, so forged headers cannot evict real ones. */
  #remember(id: string, peer: PeerSession): PeerSession {
    const known = this.#peers.get(id);
    if (known) return known;
    if (this.#peers.size >= MAX_PEER_SESSIONS) {
      const victim = [...this.#peers.keys()].find((key) => !this.#isLive(...splitId(key)));
      if (victim !== undefined) this.#peers.delete(victim);
    }
    this.#peers.set(id, peer);
    return peer;
  }
}

function newPeerSession(keys: RoomKeys, from: string, session: string): PeerSession {
  const key = keys.sessionKey(from, session);
  key.catch(() => undefined);
  return { key, window: new ReplayWindow() };
}

function splitId(id: string): [string, string] {
  const [deviceId = "", session = ""] = id.split(".");
  return [deviceId, session];
}
