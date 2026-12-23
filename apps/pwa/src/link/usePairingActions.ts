import { newRoomSecret } from "@lumiglot/link";
import type { MessageKey, Translate } from "../i18n/i18n";
import { pairWith, unlinkThisDevice } from "./link-boot";
import type { LinkService } from "./link-service";
import type { PairingEvent } from "./pairing-flow";

export interface Notice {
  key: MessageKey;
  tone: "ok" | "error";
}

const FAILED: Notice = { key: "link.failed", tone: "error" };

/** The pairing screen's actions that touch storage or the network. Never throw. */
export function usePairingActions(
  service: LinkService | null,
  t: Translate,
  dispatch: (event: PairingEvent) => void,
  setNotice: (notice: Notice | null) => void,
) {
  const attempt = async (work: () => Promise<boolean>) => {
    try {
      if (!(await work())) setNotice(FAILED);
    } catch {
      setNotice(FAILED);
    }
  };

  const pair = (secret: string) => attempt(async () => (await pairWith(secret)) !== null);

  const show = () =>
    attempt(async () => {
      const linked = service ?? (await pairWith(newRoomSecret()));
      if (linked) dispatch({ type: "show" });
      return linked !== null;
    });

  const unlink = () =>
    attempt(async () => {
      if (!window.confirm(t("link.unlinkConfirm"))) return true;
      await unlinkThisDevice();
      dispatch({ type: "cancel" });
      setNotice({ key: "link.unlinked", tone: "ok" });
      return true;
    });

  const replace = () =>
    attempt(async () => {
      if (!service || !window.confirm(t("link.replaceConfirm"))) return true;
      const replaced = await service.replaceSecret();
      if (replaced) dispatch({ type: "show" });
      return replaced;
    });

  return { pair, show, unlink, replace };
}
