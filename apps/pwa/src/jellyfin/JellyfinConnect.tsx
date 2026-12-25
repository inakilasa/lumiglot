import { useState } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { type ConnectProblem, useQuickConnect } from "./useQuickConnect";

const PROBLEM_KEYS: Record<ConnectProblem, MessageKey> = {
  empty: "jellyfin.problem.empty",
  invalid: "jellyfin.problem.invalid",
  "not-https": "jellyfin.problem.notHttps",
  credentials: "jellyfin.problem.credentials",
  extra: "jellyfin.problem.extra",
  unreachable: "jellyfin.problem.unreachable",
  timeout: "jellyfin.problem.unreachable",
  "qc-off": "jellyfin.problem.qcOff",
  expired: "jellyfin.problem.expired",
  refused: "jellyfin.problem.refused",
  other: "jellyfin.problem.other",
};

/** Address → "is this your server?" → Quick Connect code. Lumiglot never sees a password. */
export function JellyfinConnect({ t }: { t: Translate }) {
  const { state, check, confirm, cancel } = useQuickConnect();
  const [address, setAddress] = useState("");

  if (state.step === "confirm") {
    return (
      <div className="step">
        <p>
          {t("jellyfin.confirm")} <strong>{state.name || t("jellyfin.unnamed")}</strong> ·{" "}
          <span className="break-anywhere">{state.url}</span>
        </p>
        <div className="actions">
          <button
            type="button"
            className="primary"
            onClick={() => void confirm(state.url, state.name)}
          >
            {t("jellyfin.connect")}
          </button>
          <button type="button" onClick={cancel}>
            {t("jellyfin.cancel")}
          </button>
        </div>
      </div>
    );
  }
  if (state.step === "code") {
    return (
      <div className="step">
        <p>{t("jellyfin.codeHelp")}</p>
        <p>
          <span className="visually-hidden">{t("jellyfin.codeLabel")}: </span>
          <span className="jellyfin-code">{state.code}</span>
        </p>
        <p role="status">{t("jellyfin.waiting")}</p>
        <button type="button" onClick={cancel}>
          {t("jellyfin.cancel")}
        </button>
      </div>
    );
  }
  const problem = state.step === "address" ? state.problem : undefined;
  return (
    <form
      className="search"
      onSubmit={(event) => {
        event.preventDefault();
        void check(address);
      }}
    >
      <p className="hint">{t("jellyfin.httpsHelp")}</p>
      <label htmlFor="jellyfin-address">{t("jellyfin.address")}</label>
      <div className="actions">
        <input
          id="jellyfin-address"
          type="url"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="https://jellyfin.example.org"
          aria-invalid={problem ? true : undefined}
          aria-describedby="jellyfin-address-status"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
        <button type="submit" disabled={state.step === "checking"}>
          {t("jellyfin.check")}
        </button>
      </div>
      <p
        id="jellyfin-address-status"
        role={problem ? "alert" : "status"}
        className={problem ? "feedback error" : "feedback"}
      >
        {state.step === "checking"
          ? t("jellyfin.checking")
          : problem
            ? t(PROBLEM_KEYS[problem])
            : ""}
      </p>
    </form>
  );
}
