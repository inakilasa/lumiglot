// The short code on the link page (M8-T5a): this browser shows the code, the phone types it, both
// compare six digits (docs/adr/0009, M7c-T4b). The phone receives this browser's room secret only
// after both people said yes. The rendezvous runs on this page, never in a web page.
import {
  formatPairingCode,
  newPairingCode,
  PAIRING_TIMES,
  type PairingState,
  parseRoomSecret,
  rendezvousRoomId,
  ShowerSession,
  webEphemeral,
  webRandom,
  x25519Supported,
} from "@lumiglot/link";
import { createRelayTransport } from "@lumiglot/link-relay";
import { translator } from "../../shared/i18n";

const t = translator();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function render(state: PairingState): void {
  const compare = $("compare");
  compare.hidden = state.phase !== "comparing";
  const line = $("code-state");
  if (state.phase === "comparing") {
    $("digits").textContent = `${state.digits.slice(0, 3)} ${state.digits.slice(3)}`;
    line.textContent = state.confirmedHere ? t("link.waitOther") : "";
    $<HTMLButtonElement>("yes").disabled = state.confirmedHere;
  } else if (state.phase === "done") {
    line.textContent = t("link.codeDone");
    $("code").hidden = true;
  } else if (state.phase === "failed") {
    // The secret may have left this browser without the other side saying it is the phone.
    const leaked = state.reason === "unconfirmed-after-share";
    line.textContent = t(leaked ? "link.codeLeaked" : "link.codeFailed");
    $("code").hidden = true;
  } else line.textContent = t("link.codeWaiting");
  $<HTMLButtonElement>("code-show").hidden = state.phase !== "done" && state.phase !== "failed";
}

/** Shows a new code and runs the pairing until it ends; `secret` is this browser's room secret. */
export function bindCodeFlow(secret: () => string | null): void {
  let session: ShowerSession | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  $("code-show").textContent = t("link.codeShow");
  $("yes").textContent = t("link.yes");
  $("no").textContent = t("link.no");
  $("compare-question").textContent = t("link.compare");
  $("yes").addEventListener("click", () => void session?.yes());
  $("no").addEventListener("click", () => void session?.no());
  addEventListener("pagehide", () => session?.cancel());
  $("code-show").addEventListener("click", async () => {
    if (!(await x25519Supported())) {
      $("code-state").textContent = t("link.codeUnsupported");
      return;
    }
    session?.dispose();
    if (timer !== null) clearInterval(timer);
    const code = newPairingCode(webRandom);
    const room = await rendezvousRoomId(code);
    $("code").textContent = t("link.code", { code: formatPairingCode(code) });
    $("code").hidden = false;
    session = new ShowerSession(room, {
      transport: createRelayTransport(__LINK_RELAY_URL__ ? { relayUrl: __LINK_RELAY_URL__ } : {}),
      now: Date.now,
      ephemeral: webEphemeral,
      random: webRandom,
      onChange: (state) => {
        render(state);
        // Ended: keep ticking a little (a lost goodbye is repeated), then stop for good.
        const ended = state.phase === "done" || state.phase === "failed";
        const mine = timer;
        if (ended && mine !== null)
          setTimeout(() => clearInterval(mine), PAIRING_TIMES.lingerMs + 1_500);
      },
      roomSecret: () => {
        const bytes = parseRoomSecret(secret() ?? "");
        if (!bytes) throw new Error("no room secret");
        return bytes;
      },
      onDone: () => undefined,
    });
    session.start();
    timer = setInterval(() => session?.tick(), 1_000);
    $<HTMLButtonElement>("code-show").hidden = true;
  });
}
