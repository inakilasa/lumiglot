import type { Translate } from "../i18n/i18n";
import { isFollowed } from "./link-snapshot";
import { UseHere } from "./UseHereButton";
import { useLinkService, useLinkSnapshot } from "./useLinkService";

/** On the phone's player: is a screen following, or is the link down? Nothing if never linked. */
export function LinkStatusLine({
  t,
  held = false,
  cuesRefused = false,
}: {
  t: Translate;
  held?: boolean;
  cuesRefused?: boolean;
}) {
  const snapshot = useLinkSnapshot(useLinkService());
  if (snapshot?.problem === "other-tab") return <UseHere t={t} />;
  if (!snapshot || snapshot.phase === "connecting" || snapshot.phase === "alone") return null;
  const lost = snapshot.phase !== "linked";
  const following = isFollowed(snapshot);
  const key = lost
    ? "link.remote.lost"
    : held && following
      ? "link.remote.held"
      : following
        ? "link.remote.following"
        : "link.remote.alone";
  return (
    <>
      <p className="hint link-remote" role="status">
        {t(key)}
      </p>
      {cuesRefused && !lost && (
        <p className="feedback error link-remote" role="status">
          {t("link.remote.tooLarge")}
        </p>
      )}
    </>
  );
}
