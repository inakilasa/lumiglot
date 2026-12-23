import { type AsrModelId, ENGINE_SAMPLE_RATE } from "@lumiglot/sync";
import { useCallback, useRef, useState } from "react";
import type { AsrService } from "../asr-types";
import { SpeedJudge, type SpeedVerdict } from "./speed-check";

/** A model found too slow on this device during this page (shown once, remembered in history). */
export interface SlowFinding {
  readonly model: AsrModelId;
  readonly median: number;
}

/**
 * Checks the estimate against real windows (ADR-0008): per model, the median of window time ÷
 * audio over ≥ 8 windows. Too slow → remembered for this model and speech-code version, the
 * caller re-chooses (`onSlow`) and the user is told. The running session goes on as it is.
 */
export function useSpeedWatch(service: AsrService | null, onSlow: () => void) {
  const judge = useRef(new SpeedJudge<AsrModelId>());
  const [slow, setSlow] = useState<SlowFinding | undefined>(undefined);
  const [measured, setMeasured] = useState<SpeedVerdict | undefined>(undefined);

  const onWindow = useCallback(
    (model: AsrModelId, ms: number, samples: number) => {
      const { verdict, newlySlow } = judge.current.add(
        model,
        ms,
        (samples / ENGINE_SAMPLE_RATE) * 1000,
      );
      if (verdict) setMeasured(verdict);
      if (!verdict || !newlySlow || !service) return;
      void service.history().then((history) => {
        history.markSlow(model, verdict.median);
        setSlow({ model, median: verdict.median });
        onSlow();
      });
    },
    [service, onSlow],
  );

  /** The user chose or retried `model`: measure it afresh. */
  const forget = useCallback((model: AsrModelId) => judge.current.forget(model), []);
  const dismissSlow = useCallback(() => setSlow(undefined), []);
  return { slow, measured, onWindow, forget, dismissSlow };
}
