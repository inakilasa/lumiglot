import type { MessageKey, Translate } from "../i18n/i18n";
import type { LinkSnapshot } from "./link-service";
import { RenameField } from "./RenameField";
import { UseHere } from "./UseHereButton";

interface Props {
  snapshot: LinkSnapshot;
  locale: string;
  t: Translate;
  onRename: (label: string) => Promise<boolean>;
  onUnlink: () => void;
  onReplace: () => void;
}

/** Linked and answered: a device that does not answer us yet is not "working" (M7c-T8). */
const working = ({ phase, quiet }: LinkSnapshot) => phase === "linked" && !quiet;

function statusKey(snapshot: LinkSnapshot): MessageKey {
  if (snapshot.problem) return `link.status.${snapshot.problem}`;
  return working(snapshot) ? "link.status.linked" : "link.status.waiting";
}

function statusTone(snapshot: LinkSnapshot): string {
  if (snapshot.problem) return "feedback error";
  return working(snapshot) ? "ok" : "";
}

export function DevicePanel({ snapshot, locale, t, onRename, onUnlink, onReplace }: Props) {
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  return (
    <section className="link-panel" aria-labelledby="link-devices-title">
      {snapshot.problem === "other-tab" ? (
        <UseHere t={t} />
      ) : (
        <p role="status" className={`link-status ${statusTone(snapshot)}`}>
          {t(statusKey(snapshot))}
        </p>
      )}
      <h3 id="link-devices-title">{t("link.devices.title")}</h3>
      {snapshot.devices.length === 0 ? (
        <p className="hint">{t("link.devices.none")}</p>
      ) : (
        <ul className="link-devices">
          {snapshot.devices.map((device) => (
            <li key={device.id}>
              <span className="link-device-name">{device.label}</span>
              <span className={device.connected ? "link-on" : "hint"}>
                {device.connected
                  ? t("link.devices.connected")
                  : `${t("link.devices.lastSeen")} ${when.format(device.lastSeen)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">{t("link.devices.otherNames")}</p>
      <RenameField label={snapshot.label} t={t} onRename={onRename} />
      <div className="link-danger">
        <button type="button" className="danger" onClick={onUnlink}>
          {t("link.unlink")}
        </button>
        <p className="hint">{t("link.replaceHelp")}</p>
        <button type="button" className="danger" onClick={onReplace}>
          {t("link.replace")}
        </button>
      </div>
    </section>
  );
}
