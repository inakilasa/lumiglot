import { useSyncExternalStore } from "react";
import { currentLinkService, subscribeLinkService } from "./link-runtime";
import type { LinkService, LinkSnapshot } from "./link-service";

export function useLinkService(): LinkService | null {
  return useSyncExternalStore(subscribeLinkService, currentLinkService);
}

const noSubscribe = () => () => undefined;
const noSnapshot = () => null;

export function useLinkSnapshot(service: LinkService | null): LinkSnapshot | null {
  return useSyncExternalStore(
    service ? (listener) => service.subscribe(listener) : noSubscribe,
    service ? () => service.snapshot() : noSnapshot,
  );
}
