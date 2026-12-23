import { newRoomSecret } from "@lumiglot/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { pairWith, unlinkThisDevice } from "./link-boot";
import type { LinkService } from "./link-service";
import { consumePairFragment } from "./pair-fragment";
import { parsePairText } from "./pair-link";
import {
  type CameraProblem,
  IDLE,
  type PairingEvent,
  type PairingView,
  type PairSource,
  pairingStep,
} from "./pairing-flow";

/** Drives the pairing screen: the pure flow plus the few side effects it asks for. */
export function usePairing(service: LinkService | null, t: Translate) {
  const [view, setView] = useState<PairingView>(IDLE);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const viewRef = useRef(view);
  const secretRef = useRef(service?.secret ?? null);
  secretRef.current = service?.secret ?? null;

  const dispatch = useCallback((event: PairingEvent) => {
    const step = pairingStep(viewRef.current, event, { currentSecret: secretRef.current });
    viewRef.current = step.view;
    setView(step.view);
    if (event.type !== "parsed") setNotice(null);
    if (step.effect) {
      const secret = step.effect.pair;
      void pairWith(secret).then((paired) => setNotice(paired ? null : "link.failed"));
    }
  }, []);

  const parse = useCallback(
    async (from: PairSource, text: string) => {
      dispatch({ type: "parsed", from, result: await parsePairText(text) });
    },
    [dispatch],
  );

  useEffect(() => {
    // A pairing link the app was opened with (already removed from the address bar).
    const fragment = consumePairFragment();
    if (fragment) void parse("opened", fragment);
  }, [parse]);

  const show = async () => {
    if (!secretRef.current && !(await pairWith(newRoomSecret()))) {
      setNotice("link.failed");
      return;
    }
    dispatch({ type: "show" });
  };

  const unlink = async () => {
    if (!window.confirm(t("link.unlinkConfirm"))) return;
    await unlinkThisDevice();
    dispatch({ type: "cancel" });
    setNotice("link.unlinked");
  };

  const replace = async () => {
    if (!service || !window.confirm(t("link.replaceConfirm"))) return;
    if (!(await service.replaceSecret())) {
      setNotice("link.failed");
      return;
    }
    dispatch({ type: "show" });
  };

  return {
    view,
    notice,
    show,
    unlink,
    replace,
    scan: () => dispatch({ type: "scan" }),
    paste: () => dispatch({ type: "paste" }),
    cancel: () => dispatch({ type: "cancel" }),
    confirm: () => dispatch({ type: "confirmed" }),
    cameraFailed: (problem: CameraProblem) => dispatch({ type: "camera-failed", problem }),
    scanned: (text: string) => void parse("scan", text),
    pasted: (text: string) => void parse("paste", text),
  };
}
