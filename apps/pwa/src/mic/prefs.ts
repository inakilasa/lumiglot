// Mic preferences, kept on this device only (no audio, no identifiers): has the user read the
// privacy notice, and battery saver. Stored values are untrusted: anything unexpected = defaults.
const KEY = "lumiglot.mic";

export interface MicPrefs {
  noticeAccepted: boolean;
  batterySaver: boolean;
}

export const DEFAULT_MIC_PREFS: MicPrefs = { noticeAccepted: false, batterySaver: false };

export function parseMicPrefs(raw: string | null): MicPrefs {
  try {
    const value: unknown = raw === null ? null : JSON.parse(raw);
    if (typeof value !== "object" || value === null) return DEFAULT_MIC_PREFS;
    const { noticeAccepted, batterySaver } = value as Record<string, unknown>;
    return { noticeAccepted: noticeAccepted === true, batterySaver: batterySaver === true };
  } catch {
    return DEFAULT_MIC_PREFS;
  }
}

export function loadMicPrefs(): MicPrefs {
  try {
    return parseMicPrefs(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_MIC_PREFS;
  }
}

export function saveMicPrefs(prefs: MicPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Storage blocked: the choice lasts for this session only.
  }
}
