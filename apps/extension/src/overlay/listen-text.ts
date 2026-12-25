// What the box's listening line says (M8-T4). Plain text only.
import type { ListenStatus } from "../audio/listen-session";
import type { MessageKey } from "../shared/i18n";
import { formatOffset } from "../shared/i18n-own";

type T = (key: MessageKey, values?: Record<string, string | number>) => string;

export function listenText(status: ListenStatus, t: T, lang: "en" | "es"): string {
  if (status.phase === "listening") {
    if (status.waiting === "paused") return t("listen.waitPaused");
    if (status.waiting === "rate") return t("listen.waitRate");
    if (status.waiting === "seeking") return t("listen.waitSeeking");
    return t("listen.listening", { s: Math.floor(status.heardMs / 1000) });
  }
  if (status.phase === "found" && status.map) {
    const offset = formatOffset(status.map.offsetMs, lang);
    return t(status.map.scale === 1 ? "listen.found" : "listen.foundRate", { offset });
  }
  if (status.phase === "notFound") return t("listen.notFound");
  if (status.end === "paused") return t("listen.paused");
  if (status.end === "protected") return t("listen.protected");
  if (status.end === "frames") return t("listen.frames");
  if (status.end === "stopped") return t("listen.stopped");
  return t("listen.lost");
}
