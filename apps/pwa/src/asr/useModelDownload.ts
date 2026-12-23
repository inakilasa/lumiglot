import { useCallback, useRef, useState } from "react";
import { type AsrOffer, type AsrState, errorCode } from "./asr-model-state";
import type { AsrService } from "./asr-types";

/**
 * The offered model's download after the user's tap: progress, cancel, failure. `refresh` runs
 * afterwards so the choice reflects what is installed now.
 */
export function useModelDownload(
  service: AsrService | null,
  offer: AsrOffer | undefined,
  refresh: (service: AsrService) => Promise<void>,
) {
  const [transfer, setTransfer] = useState<AsrState | null>(null); // downloading or failed
  const downloading = useRef<AbortController | null>(null);

  const download = useCallback(async () => {
    if (!service || !offer || downloading.current) return;
    const own = new AbortController();
    downloading.current = own;
    setTransfer({ phase: "downloading", done: 0, total: offer.bytes });
    try {
      await service.download(
        offer.id,
        (done, total) => !own.signal.aborted && setTransfer({ phase: "downloading", done, total }),
        own.signal,
      );
      setTransfer(null);
    } catch (error) {
      setTransfer(own.signal.aborted ? null : { phase: "error", error: errorCode(error) });
    } finally {
      downloading.current = null;
      await refresh(service).catch(() => undefined);
    }
  }, [service, offer, refresh]);

  const cancel = useCallback(() => downloading.current?.abort(), []);
  return { transfer, setTransfer, downloading, download, cancel };
}
