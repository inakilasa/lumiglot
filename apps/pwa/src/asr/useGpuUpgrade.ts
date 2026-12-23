import type { AsrModelId } from "@lumiglot/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AsrService } from "./asr-types";

export type GpuUpgradeState =
  | { phase: "none" }
  | { phase: "offer"; bytes: number }
  | { phase: "downloading"; done: number; total: number }
  | { phase: "done" }
  | { phase: "failed"; bytes: number };

/**
 * Optional WebGPU runtime for a device that already holds the CPU-only one (M7b-T7): offered,
 * never downloaded without a tap. A failed download changes nothing (the CPU runtime stays).
 * Mounted only while the speech model is ready.
 */
export function useGpuUpgrade(service: AsrService | null, model: AsrModelId) {
  const [state, setState] = useState<GpuUpgradeState>({ phase: "none" });
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!service) return;
    let current = true;
    service
      .gpuUpgrade(model)
      .then(
        (offer) => current && setState(offer ? { phase: "offer", ...offer } : { phase: "none" }),
      )
      .catch(() => current && setState({ phase: "none" }));
    return () => {
      current = false;
      running.current?.abort();
    };
  }, [service, model]);

  const download = useCallback(async () => {
    if (!service || running.current) return;
    if (state.phase !== "offer" && state.phase !== "failed") return;
    const own = new AbortController();
    running.current = own;
    const { bytes } = state;
    setState({ phase: "downloading", done: 0, total: bytes });
    try {
      await service.downloadGpuUpgrade(
        (done, total) => !own.signal.aborted && setState({ phase: "downloading", done, total }),
        own.signal,
      );
      setState({ phase: "done" });
    } catch {
      setState(own.signal.aborted ? { phase: "offer", bytes } : { phase: "failed", bytes });
    } finally {
      running.current = null;
    }
  }, [service, state]);

  return { state, download };
}
