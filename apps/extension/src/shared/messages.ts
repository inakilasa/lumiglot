// Messages between the extension's own pages and its service worker / content script.

import type { OwnStatus } from "./audio-messages";
import { siteOrigin } from "./sites";
import { z } from "./zod";

const originSchema = z.string().refine((value) => siteOrigin(value) === value);

/** Popup -> background. */
export const backgroundMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("enable-site"), origin: originSchema, tabId: z.number().int() }),
  z.object({ type: z.literal("disable-site"), origin: originSchema }),
]);
export type BackgroundMessage = z.infer<typeof backgroundMessageSchema>;

/** Popup -> content script. */
export const pageMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status") }),
  z.object({ type: z.literal("adjust"), on: z.boolean() }),
]);
export type PageMessage = z.infer<typeof pageMessageSchema>;

export interface PageStatus {
  adapter: string | null;
  adjusting: boolean;
  /** A bare <video> is full screen right now, or was on this page: the box cannot show there. */
  bareFullscreen: boolean;
  /** The own file and listening (M8-T4); null when there is no player. */
  own: OwnStatus | null;
}

// ── Content script -> background: dictionary lookups and saving a word ─────────────────────────
// The heavy data (dictionary, frequency list) lives in the background, loaded only when needed, so
// the script injected into pages stays small and the files are not reachable from pages.

const lineSchema = z.string().max(2_000);
const langSchema = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/);

export const dataMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("lookup"),
    lang: langSchema,
    line: lineSchema,
    from: z.number().int().min(0).max(2_000),
    to: z.number().int().min(0).max(2_000),
  }),
  z.object({ type: z.literal("glosses"), lang: langSchema, line: lineSchema }),
  z.object({
    type: z.literal("save-word"),
    lang: langSchema,
    text: z.string().min(1).max(100),
    sentence: lineSchema,
    title: z.string().max(200).optional(),
    timestampMs: z.number().int().min(0).max(100_000_000_000).optional(),
  }),
]);
export type DataMessage = z.infer<typeof dataMessageSchema>;

/** `unavailable`: no dictionary for this language; `failed`: the file did not load. */
export const dataStatusSchema = z.enum(["ready", "unavailable", "failed"]);
export type DataStatus = z.infer<typeof dataStatusSchema>;

const senseSchema = z.tuple([
  z.string().max(40),
  z.array(z.string().max(200)).max(20),
  z.array(z.string().max(500)).max(10),
]);

export const lookupReplySchema = z.object({
  status: dataStatusSchema,
  results: z
    .array(
      z.object({
        term: z.string().max(200),
        kind: z.enum(["word", "expression"]),
        senses: z.array(senseSchema).max(30),
      }),
    )
    .max(20),
});
export type LookupReply = z.infer<typeof lookupReplySchema>;

export const glossesReplySchema = z.object({
  status: dataStatusSchema,
  items: z
    .array(
      z.object({
        surface: z.string().max(200),
        gloss: z.string().max(300),
        kind: z.enum(["word", "expression"]),
      }),
    )
    .max(10),
});
export type GlossesReply = z.infer<typeof glossesReplySchema>;

export const saveReplySchema = z.object({ ok: z.boolean() });
