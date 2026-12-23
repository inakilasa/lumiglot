import { COMMAND_TTL_MS, MAX_COMMAND_UNCERTAINTY_MS, SEEN_COMMANDS } from "./limits.js";
import type { Capabilities, CommandMessage, RejectReason } from "./protocol.js";

/** `apply` is false for a repeated command: answer "ok" again, change nothing. */
const MAX_REMOTE_SESSIONS = 64;

export type CommandVerdict = { ok: true; apply: boolean } | { ok: false; reason: RejectReason };

/**
 * Source side. A command takes effect at most once, only if the source declared the
 * capability, only for the current term, only in order per remote session, and only while
 * fresh on the source clock: a "pause" queued before a phone lost network never fires after
 * it reconnects. Duplicates get the first verdict again, without a second effect.
 */
export class CommandGate {
  readonly #verdicts = new Map<string, CommandVerdict>();
  readonly #lastSeq = new Map<string, number>();

  check(
    command: CommandMessage,
    fromSession: string,
    ctx: { isSource: boolean; term: number; caps: Capabilities; sourceNow: number },
  ): CommandVerdict {
    const previous = this.#verdicts.get(command.id);
    if (previous) return previous.ok ? { ok: true, apply: false } : previous;
    const verdict = this.#judge(command, fromSession, ctx);
    this.#remember(command.id, verdict);
    if (verdict.ok || verdict.reason === "expired") this.#setSeq(fromSession, command.seq);
    return verdict;
  }

  #judge(
    command: CommandMessage,
    fromSession: string,
    ctx: { isSource: boolean; term: number; caps: Capabilities; sourceNow: number },
  ): CommandVerdict {
    if (!ctx.isSource) return { ok: false, reason: "not-source" };
    if (command.term !== ctx.term) return { ok: false, reason: "stale-term" };
    if (!ctx.caps[command.kind]) return { ok: false, reason: "not-supported" };
    if (command.kind === "seek" && command.positionMs === undefined) {
      return { ok: false, reason: "bad-request" };
    }
    if (command.seq <= (this.#lastSeq.get(fromSession) ?? -1)) {
      return { ok: false, reason: "out-of-order" };
    }
    const age = ctx.sourceNow - command.issuedAt;
    if (age > command.ttlMs || age < -command.ttlMs) return { ok: false, reason: "expired" };
    return { ok: true, apply: true };
  }

  #setSeq(session: string, seq: number): void {
    this.#lastSeq.delete(session);
    this.#lastSeq.set(session, seq);
    if (this.#lastSeq.size > MAX_REMOTE_SESSIONS) {
      const oldest = this.#lastSeq.keys().next().value;
      if (oldest !== undefined) this.#lastSeq.delete(oldest);
    }
  }

  #remember(id: string, verdict: CommandVerdict): void {
    this.#verdicts.set(id, verdict);
    if (this.#verdicts.size > SEEN_COMMANDS) {
      const oldest = this.#verdicts.keys().next().value;
      if (oldest !== undefined) this.#verdicts.delete(oldest);
    }
  }
}

export type CommandBlock = "not-linked" | "no-source" | "not-supported" | "clock-unknown";

/**
 * Remote side: whether a button may be offered at all. Commands are never queued: if the
 * link is down the remote says so instead of sending later.
 */
export function commandBlock(
  kind: CommandMessage["kind"],
  ctx: {
    linked: boolean;
    sourceKnown: boolean;
    caps: Capabilities;
    offsetUncertaintyMs: number | null;
  },
): CommandBlock | null {
  if (!ctx.linked) return "not-linked";
  if (!ctx.sourceKnown) return "no-source";
  if (!ctx.caps[kind]) return "not-supported";
  const u = ctx.offsetUncertaintyMs;
  if (u === null || u > MAX_COMMAND_UNCERTAINTY_MS) return "clock-unknown";
  return null;
}

export const DEFAULT_COMMAND_TTL_MS = COMMAND_TTL_MS;

const RESEND_AFTER_MS = 800;

/**
 * Remote side: a command lost on the way is sent again, same id and seq (the source applies
 * it once), until acked or until half its TTL is gone. Forgotten on any reconnection: a
 * command never survives a lost link.
 */
export class CommandSender {
  readonly #pending = new Map<string, { message: CommandMessage; sentAt: number; first: number }>();

  sent(message: CommandMessage, now: number): void {
    this.#pending.set(message.id, { message, sentAt: now, first: now });
  }

  /** True the first time an ack for one of our pending commands arrives. */
  acked(id: string): boolean {
    return this.#pending.delete(id);
  }

  forget(): void {
    this.#pending.clear();
  }

  /** Commands to send again now. */
  due(now: number): CommandMessage[] {
    const out: CommandMessage[] = [];
    for (const [id, entry] of this.#pending) {
      if (now - entry.first > entry.message.ttlMs / 2) this.#pending.delete(id);
      else if (now - entry.sentAt >= RESEND_AFTER_MS) {
        entry.sentAt = now;
        out.push(entry.message);
      }
    }
    return out;
  }
}

/** Remote side: builds, sends again and forgets commands (one sequence per remote session). */
export class RemoteCommands {
  readonly #sender = new CommandSender();
  #seq = 0;

  /** The message to send, or why not (never queued: after a loss the user taps again). */
  prepare(
    kind: CommandMessage["kind"],
    positionMs: number | undefined,
    ctx: {
      linked: boolean;
      sourceKnown: boolean;
      caps: Capabilities;
      offset: { offsetMs: number; uncertaintyMs: number } | null;
      term: number;
      now: number;
      newId: () => string;
    },
  ): { blocked: CommandBlock } | { message: CommandMessage } {
    const { offset } = ctx;
    const blocked = commandBlock(kind, {
      ...ctx,
      offsetUncertaintyMs: offset?.uncertaintyMs ?? null,
    });
    if (blocked || !offset) return { blocked: blocked ?? "clock-unknown" };
    const base = { t: "cmd", id: ctx.newId(), seq: this.#seq++, term: ctx.term, kind } as const;
    const pos = positionMs === undefined ? {} : { positionMs };
    const issuedAt = ctx.now + offset.offsetMs;
    const message = { ...base, ...pos, issuedAt, ttlMs: COMMAND_TTL_MS };
    this.#sender.sent(message, ctx.now);
    return { message };
  }

  acked(id: string): boolean {
    return this.#sender.acked(id);
  }

  forget(): void {
    this.#sender.forget();
  }

  due(now: number): CommandMessage[] {
    return this.#sender.due(now);
  }
}
