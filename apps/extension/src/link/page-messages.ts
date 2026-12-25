// Messages between the extension's own pages (popup, link page) and the background about the link
// (M8-T5a). Status replies carry no secret, room or device id: only the phase, the shared tab and
// the labels of the devices in the room.
import { z } from "../shared/zod";

export const linkPageMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("link-status") }),
  /** The user chose to share this tab (the popup's tab). */
  z.strictObject({
    type: z.literal("link-share"),
    tabId: z.number().int().nonnegative(),
    /** The tab's site as the popup read it (activeTab): the share ends if the tab goes elsewhere. */
    page: z.string().min(1).max(300),
  }),
  z.strictObject({ type: z.literal("link-stop") }),
  /** The link page stored a new link (it reloads nothing until the user shares a tab). */
  z.strictObject({ type: z.literal("link-paired") }),
  z.strictObject({ type: z.literal("link-unlink") }),
]);
export type LinkPageMessage = z.infer<typeof linkPageMessageSchema>;

export const linkStatusSchema = z.strictObject({
  paired: z.boolean(),
  phase: z.enum(["off", "alone", "connecting", "linked", "standalone", "rejoining"]),
  tabId: z.number().int().nullable(),
  /** Why sharing failed when the user asked for it ("no-box": the extension is not on in that tab). */
  refused: z.enum(["no-box", "not-paired"]).nullable(),
  devices: z.array(z.string().max(40)).max(4),
  problem: z.enum(["offline", "unreachable", "full"]).nullable(),
});
export type LinkStatus = z.infer<typeof linkStatusSchema>;

/** Sent by the background to its own pages when the status changed (they ask again). */
export const LINK_CHANGED = { type: "link-changed" } as const;
export const linkChangedSchema = z.strictObject({ type: z.literal("link-changed") });
