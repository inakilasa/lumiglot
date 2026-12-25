// What we read from a Jellyfin server: untrusted, so only the fields we use, capped (ADR-0017 §7).
import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .max(10_000)
    .transform((s) => s.slice(0, max));
const guid = z.string().regex(/^[0-9a-fA-F-]{32,36}$/);

export const publicInfoSchema = z.object({
  ServerName: text(100).optional(),
  Id: z.string().max(64).optional(),
});

export const systemTimeSchema = z.object({
  ReceiveTime: z.string().max(40),
  RespondTime: z.string().max(40),
});
export const legacyTimeSchema = z.object({
  RequestReceptionTime: z.string().max(40),
  ResponseTransmissionTime: z.string().max(40),
});

export const quickConnectStartSchema = z.object({
  Secret: z.string().regex(/^[A-Za-z0-9]{16,128}$/),
  Code: z.string().regex(/^[A-Za-z0-9]{4,12}$/),
});
export const quickConnectStateSchema = z.object({ Authenticated: z.boolean() });
export const authResultSchema = z.object({
  AccessToken: z.string().regex(/^[A-Za-z0-9._-]{8,200}$/),
  User: z.object({ Id: guid }),
});

const providerIds = z.record(z.string().max(40), z.string().max(40)).optional().catch(undefined);
const count = z.number().int().min(0).max(10_000).optional().catch(undefined);

export const nowPlayingSchema = z.object({
  Id: z.string().regex(/^[0-9a-fA-F-]{1,64}$/),
  Type: z.string().max(40),
  Name: text(200).optional(),
  SeriesName: text(200).optional().catch(undefined),
  ParentIndexNumber: count,
  IndexNumber: count,
  ProductionYear: count,
  ProviderIds: providerIds,
});

export const sessionSchema = z.object({
  Id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  UserId: guid.optional(),
  DeviceName: text(60).optional().catch(undefined),
  Client: text(60).optional().catch(undefined),
  SupportsMediaControl: z.boolean().optional().catch(false),
  LastPlaybackCheckIn: z.string().max(40).optional().catch(undefined),
  NowPlayingItem: nowPlayingSchema.optional(),
  PlayState: z
    .object({
      PositionTicks: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
      IsPaused: z.boolean().optional(),
      CanSeek: z.boolean().optional(),
    })
    .optional(),
});
export type RawSession = z.infer<typeof sessionSchema>;

export const MAX_SESSIONS = 50;

/** Valid sessions only, at most 50; one odd entry never hides the others. */
export function parseSessions(body: unknown): RawSession[] | null {
  if (!Array.isArray(body)) return null;
  return body.slice(0, MAX_SESSIONS).flatMap((entry: unknown) => {
    const parsed = sessionSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Jellyfin's UTC timestamps (up to 7 decimals; Safari's Date.parse is not trusted with them). */
export function parseServerTime(value: string): number | null {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]00:00)?$/.exec(value);
  if (!match) return null;
  const [, y, mo, d, h, mi, s, fraction = ""] = match;
  const ms = Number(`${fraction}000`.slice(0, 3));
  const at = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s), ms);
  const fine = Number(`0.${fraction.slice(3) || "0"}`);
  return Number.isFinite(at) ? at + fine : null;
}
