import { useCallback, useSyncExternalStore } from "react";
import { currentLinkService, subscribeLinkService } from "./link-runtime";
import type { LinkService, LinkSnapshot } from "./link-service";

export function useLinkService(): LinkService | null {
  return useSyncExternalStore(subscribeLinkService, currentLinkService);
}

const noSubscribe = () => () => undefined;
const noSnapshot = () => null;

export function useLinkSnapshot(service: LinkService | null): LinkSnapshot | null {
  const subscribe = useCallback(
    (listener: () => void) => (service ? service.subscribe(listener) : noSubscribe()),
    [service],
  );
  const snapshot = useCallback(() => (service ? service.snapshot() : noSnapshot()), [service]);
  return useSyncExternalStore(subscribe, snapshot);
}
