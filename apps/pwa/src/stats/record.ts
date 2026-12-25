// Writes one small counter into today's record. Statistics must never break the app: failures are silent.
import { addStats, dayKey, type StatsDelta } from "@lumiglot/core";
import { studyDb } from "../data/db";

const DEVICE_KEY = "lumiglot.statsDevice";

/** The device's time zone, read when needed so a trip to another zone is followed. */
export function localZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
}

/** A random label, only to keep two devices' rows apart in a merged backup. Not linked to anything. */
export function deviceId(): string {
  try {
    const stored = localStorage.getItem(DEVICE_KEY);
    if (stored !== null && /^[a-z0-9]{4,32}$/.test(stored)) return stored;
    const fresh = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
    localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch {
    return "nostorage";
  }
}

/** Erasing the statistics also drops the random device label; a new one is made on next use. */
export function forgetDevice(): void {
  try {
    localStorage.removeItem(DEVICE_KEY);
  } catch {
    // nothing to forget
  }
}

export function recordStats(lang: string, delta: StatsDelta, day?: string): void {
  const key = { day: day ?? dayKey(Date.now(), localZone()), lang, device: deviceId() };
  void addStats(studyDb(), key, delta).catch(() => undefined);
}
