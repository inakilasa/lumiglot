// Connecting with Quick Connect (ADR-0017 §3): address → confirm the server → code → approved.
import { useCallback, useEffect, useRef, useState } from "react";
import { type JellyfinApi, JellyfinError } from "./api";
import { newDeviceId } from "./connection";
import { ALLOW_LOCAL_HTTP, apiFor, rememberConnection } from "./jellyfin-state";
import { normaliseServerUrl, type ServerUrlProblem } from "./server-url";

const CHECK_EVERY_MS = 3000;
/** Jellyfin forgets a Quick Connect request after 10 minutes. */
const GIVE_UP_MS = 10 * 60_000;

export type ConnectProblem =
  ServerUrlProblem | "unreachable" | "timeout" | "qc-off" | "expired" | "refused" | "other";

export type ConnectStep =
  | { step: "address"; problem?: ConnectProblem }
  | { step: "checking" }
  | { step: "confirm"; url: string; name: string }
  | { step: "code"; url: string; code: string }
  | { step: "done" };

function problemOf(error: unknown): ConnectProblem {
  if (!(error instanceof JellyfinError)) return "other";
  if (error.problem === "unreachable" || error.problem === "timeout") return error.problem;
  if (error.problem === "unauthorized" || error.problem === "forbidden") return "refused";
  return "other";
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** One check; a passing network blip is "not yet", not the end of the wait. */
async function approvedYet(api: JellyfinApi, secret: string): Promise<boolean> {
  try {
    return await api.quickConnectApproved(secret);
  } catch (error) {
    const transient =
      error instanceof JellyfinError &&
      (error.problem === "unreachable" || error.problem === "timeout");
    if (transient) return false;
    throw error;
  }
}

async function waitForApproval(
  url: string,
  name: string,
  signal: AbortSignal,
  onCode: (code: string) => void,
) {
  const deviceId = newDeviceId();
  const api = await apiFor(url, deviceId);
  if (!(await api.quickConnectEnabled())) return "qc-off" as const;
  const { secret, code } = await api.quickConnectStart();
  onCode(code);
  const until = Date.now() + GIVE_UP_MS;
  while (!signal.aborted && Date.now() < until) {
    await pause(CHECK_EVERY_MS, signal);
    if (signal.aborted) return "cancelled" as const;
    if (!(await approvedYet(api, secret))) continue;
    const { token, userId } = await api.quickConnectFinish(secret);
    if (signal.aborted) return "cancelled" as const;
    await rememberConnection({ v: 1, base: url, userId, serverName: name, deviceId, token });
    return "done" as const;
  }
  return signal.aborted ? ("cancelled" as const) : ("expired" as const);
}

export function useQuickConnect() {
  const [state, setState] = useState<ConnectStep>({ step: "address" });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const check = useCallback(async (typed: string) => {
    const url = normaliseServerUrl(typed, ALLOW_LOCAL_HTTP);
    if (!url.ok) return setState({ step: "address", problem: url.problem });
    setState({ step: "checking" });
    try {
      const info = await (await apiFor(url.url, newDeviceId())).publicInfo();
      setState({ step: "confirm", url: url.url, name: info.name });
    } catch (error) {
      setState({ step: "address", problem: problemOf(error) });
    }
  }, []);

  const confirm = useCallback(async (url: string, name: string) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setState({ step: "checking" });
    try {
      const result = await waitForApproval(url, name, controller.signal, (code) =>
        setState({ step: "code", url, code }),
      );
      if (result === "done") setState({ step: "done" });
      else if (result !== "cancelled") setState({ step: "address", problem: result });
    } catch (error) {
      if (!controller.signal.aborted) setState({ step: "address", problem: problemOf(error) });
    }
  }, []);

  const cancel = useCallback(() => {
    abort.current?.abort();
    setState({ step: "address" });
  }, []);

  return { state, check, confirm, cancel };
}
