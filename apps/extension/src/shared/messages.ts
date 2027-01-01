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

/** Popup -> background: frames of other sites inside the page (docs/adr/0014). */
export const frameAdminSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("enable-frame"),
    page: originSchema,
    frame: originSchema,
    tabId: z.number().int(),
  }),
  z.object({ type: z.literal("disable-frame"), page: originSchema, frame: originSchema }),
  /** What the popup shows: the frame sites in this tab, and whether listening may run. */
  z.object({ type: z.literal("frames"), tabId: z.number().int() }),
  /** Which frame holds the box (the popup talks to that one). */
  z.object({ type: z.literal("box-frame"), tabId: z.number().int() }),
]);
export type FrameAdmin = z.infer<typeof frameAdminSchema>;

export const framesReplySchema = z.object({
  sites: z
    .array(z.object({ origin: z.string().max(300), refused: z.boolean(), allowed: z.boolean() }))
    .max(30),
  listen: z.enum(["ok", "protected", "unseen"]),
});
export type FramesReply = z.infer<typeof framesReplySchema>;
export const boxFrameReplySchema = z.object({ frameId: z.number().int().min(0).nullable() });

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
  /** The film's name as the page gives it: untrusted, shown as text. */
  title: string | null;
  /** The language of the film's subtitles ("fr"). */
  lang: string;
}

// ── Content script -> background: dictionary lookups and saving a word ─────────────────────────
// The heavy data (dictionary, frequency list) lives in the background, loaded only when needed, so
// the script injected into pages stays small and the files are not reachable from pages.

/** Longest word or expression that can be saved. */
export const MAX_SAVED_TEXT = 100;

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
    kind: z.enum(["word", "phrase"]),
    text: z.string().min(1).max(MAX_SAVED_TEXT),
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
        /** An expression as the line says it. */
        text: z.string().max(200).optional(),
        senses: z.array(senseSchema).max(30),
      }),
    )
    .max(20),
});
export type LookupReply = z.infer<typeof lookupReplySchema>;

/** Of one line. */
export const MAX_GLOSSES = 10;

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
    .max(MAX_GLOSSES),
});
export type GlossesReply = z.infer<typeof glossesReplySchema>;

export const saveReplySchema = z.object({ ok: z.boolean() });
