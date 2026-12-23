import type { Translate } from "../i18n/i18n";
import { useLinkService, useLinkSnapshot } from "./useLinkService";

/** On the phone's player: is a screen following, or is the link down? Nothing if never linked. */
export function LinkStatusLine({ t }: { t: Translate }) {
  const snapshot = useLinkSnapshot(useLinkService());
  if (!snapshot || snapshot.phase === "connecting" || snapshot.phase === "alone") return null;
  const lost = snapshot.phase !== "linked";
  const following = snapshot.devices.some((device) => device.connected);
  const key = lost ? "link.remote.lost" : following ? "link.remote.following" : "link.remote.alone";
  return (
    <p className="hint link-remote" role="status">
      {t(key)}
    </p>
  );
}
