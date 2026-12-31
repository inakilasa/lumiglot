import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import { useLinkService, useLinkSnapshot } from "./useLinkService";

interface Props {
  t: Translate;
  onClick: () => void;
  /** Over a film it opens a panel; elsewhere, the linked-devices screen. */
  panel?: { open: boolean; id: string };
}

/** The cast-like icon. Its screen is filled, and its name says so, while a device is connected. */
export function LinkButton({ t, onClick, panel }: Props) {
  const snapshot = useLinkSnapshot(useLinkService());
  const connected =
    snapshot?.phase === "linked" && !snapshot.quiet && snapshot.devices.some((d) => d.connected);
  return (
    <button
      type="button"
      className="round"
      aria-label={t(connected ? "link.button.connected" : "link.actions.label")}
      {...(panel ? { "aria-expanded": panel.open, "aria-controls": panel.id } : {})}
      onClick={onClick}
    >
      <Icon name={connected ? "castOn" : "cast"} />
    </button>
  );
}
