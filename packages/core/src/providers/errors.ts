export type ProviderErrorCode =
  | "missing-key"
  | "host-not-allowed"
  | "timeout"
  | "too-large"
  | "unauthorized"
  | "session-expired"
  | "rate-limited"
  | "http"
  | "network"
  | "invalid-response"
  | "invalid-request";

/**
 * The only error a provider should throw. Messages never contain secrets, query strings or
 * response bodies, so they are safe to show and log.
 */
export class ProviderError extends Error {
  constructor(
    readonly code: ProviderErrorCode,
    readonly providerId: string,
    message: string,
    readonly status?: number,
  ) {
    super(`[${providerId}] ${message}`);
    this.name = "ProviderError";
  }
}
