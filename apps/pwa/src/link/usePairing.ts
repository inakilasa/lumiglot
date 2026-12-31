import { useCallback, useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { currentLinkService, linkReady } from "./link-runtime";
import type { LinkService } from "./link-service";
import { consumePairFragment, subscribePairFragment } from "./pair-fragment";
import { parsePairText } from "./pair-link";
import {
  type CameraProblem,
  IDLE,
  type PairingEvent,
  type PairingView,
  type PairSource,
  pairingStep,
} from "./pairing-flow";
import type { CodeOutcome } from "./useCodePairing";
import { type Notice, usePairingActions } from "./usePairingActions";

const CODE_NOTICES: Record<CodeOutcome, Notice> = {
  linked: { key: "link.code.linked", tone: "ok" },
  already: { key: "link.already", tone: "ok" },
  failed: { key: "link.failed", tone: "error" },
};

/**
 * Drives the pairing screen: the pure flow plus the few side effects it asks for. `takesOpened`:
 * a link the app was opened with is confirmed here (only one place may take it).
 */
export function usePairing(service: LinkService | null, t: Translate, takesOpened: boolean) {
  const [view, setView] = useState<PairingView>(IDLE);
  const [notice, setNotice] = useState<Notice | null>(null);
  const viewRef = useRef(view);
  // Set below: the actions need `dispatch`, and a confirmed pairing needs the actions.
  const pairRef = useRef<(secret: string) => Promise<void>>(async () => undefined);

  const dispatch = useCallback((event: PairingEvent) => {
    // The live service, not the one of the last render: a boot may have finished since.
    const currentSecret = currentLinkService()?.secret ?? null;
    const step = pairingStep(viewRef.current, event, { currentSecret });
    viewRef.current = step.view;
    setView(step.view);
    if (event.type !== "parsed") setNotice(null);
    if (step.view.kind === "already") setNotice({ key: "link.already", tone: "ok" });
    if (step.effect) void pairRef.current(step.effect.pair);
  }, []);
  const actions = usePairingActions(service, t, dispatch, setNotice);
  pairRef.current = actions.pair;

  const parse = useCallback(
    async (from: PairSource, text: string) => {
      const result = await parsePairText(text);
      if (from === "opened") await linkReady(); // know whether this device is linked already
      dispatch({ type: "parsed", from, result });
    },
    [dispatch],
  );

  useEffect(() => {
    if (!takesOpened) return;
    // A pairing link the app was opened with, or that arrived while it is open (already
    // removed from the address bar).
    const take = () => {
      const fragment = consumePairFragment();
      if (fragment) void parse("opened", fragment);
    };
    take();
    return subscribePairFragment(take);
  }, [parse, takesOpened]);

  return {
    view,
    notice,
    show: actions.show,
    unlink: actions.unlink,
    replace: actions.replace,
    scan: () => dispatch({ type: "scan" }),
    paste: () => dispatch({ type: "paste" }),
    showCode: () => dispatch({ type: "code", role: "show" }),
    enterCode: () => dispatch({ type: "code", role: "enter" }),
    codeFinished: (outcome: CodeOutcome) => {
      dispatch({ type: "cancel" });
      setNotice(CODE_NOTICES[outcome]);
    },
    cancel: () => dispatch({ type: "cancel" }),
    confirm: () => dispatch({ type: "confirmed" }),
    cameraFailed: (problem: CameraProblem) => dispatch({ type: "camera-failed", problem }),
    scanned: (text: string) => void parse("scan", text),
    pasted: (text: string) => void parse("paste", text),
  };
}
