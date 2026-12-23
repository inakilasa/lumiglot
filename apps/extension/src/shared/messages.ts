// Messages between the extension's own pages and its service worker / content script.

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
}
