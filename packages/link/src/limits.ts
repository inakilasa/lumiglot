/** Wire protocol version spoken by this build. Receivers reject anything newer. */
export const PROTOCOL_VERSION = 1;

/** One encrypted frame on the wire (relay-visible JSON), in UTF-16 code units. */
export const MAX_FRAME_CHARS = 64 * 1024;
/** Plaintext JSON of one message in UTF-8 bytes (ciphertext in base64 then fits a frame). */
export const MAX_MESSAGE_BYTES = 40 * 1024;
/** Devices per room (the relay enforces it too, T3). */
export const MAX_DEVICES = 4;

/** Subtitles sent to a screen: same caps as the subtitle parser. */
export const MAX_CUES = 10_000;
export const MAX_CUE_TEXT = 1_000;
/** UTF-8 bytes of a whole track as cue JSON (a 2 MiB subtitle file, its native-language twin, JSON overhead). */
export const MAX_TRACK_BYTES = 5 * 1024 * 1024;
/** UTF-8 bytes of cue JSON per chunk. */
export const CHUNK_TARGET_BYTES = 24 * 1024;
export const MAX_CHUNKS = 512;

/** Anchors are sent on change; this keep-alive is the only periodic traffic. */
export const ANCHOR_KEEPALIVE_MS = 30_000;
/** A source not heard from for this long is "lost" (followers go on alone). */
export const SOURCE_SILENT_MS = 75_000;
/** Re-send an anchor when the observed position leaves the prediction by more than this. */
export const DRIFT_RESEND_MS = 200;
/** Followers jump instead of gliding when the error is larger than this. */
export const SNAP_MS = 1_000;
/** Gliding speed: milliseconds of correction per second of film (5 % speed change). */
export const SLEW_MS_PER_S = 50;

/** Clock pings: a burst on (re)join, then one every few minutes. */
export const PING_BURST = 4;
export const PING_BURST_GAP_MS = 400;
export const PING_EVERY_MS = 120_000;
export const CLOCK_SAMPLES = 8;
/** Assumed crystal drift between two devices, added to the offset uncertainty as samples age. */
export const CLOCK_DRIFT_PPM = 100;

/** Commands: dropped by the source after this long (measured on the source clock). */
export const COMMAND_TTL_MS = 4_000;
/** Remote does not send commands when it cannot place them on the source clock this well. */
export const MAX_COMMAND_UNCERTAINTY_MS = 1_500;
export const SEEN_COMMANDS = 256;

/** Replay window per sender session (sequence numbers). */
export const REPLAY_WINDOW = 512;

/** Reconnection backoff (full jitter). */
export const BACKOFF_BASE_MS = 1_000;
export const BACKOFF_MAX_MS = 30_000;
