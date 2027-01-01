import { useEffect, useState } from "react";
import { t } from "../shared/i18n";
import { type Film, MODES, type Mode } from "../shared/schemas";
import { type Server, ServerError } from "../shared/server";
import { isBehind, modeOf, needsRestart, setMode } from "./commands";
import type { Playing } from "./useScreens";

interface Props {
  server: Server;
  playing: Playing;
  film: Film | null;
}

/** Some TVs say which subtitles they show only every ten seconds. */
const REPORT_MS = 12_000;

/** The mode on the screen: the one just chosen, until the TV has had time to report it. */
function useShownMode(screen: Playing["screen"]) {
  const [chosen, setChosen] = useState<Mode | null>(null);
  useEffect(() => {
    if (chosen === null) return;
    const timer = window.setTimeout(() => setChosen(null), REPORT_MS);
    return () => window.clearTimeout(timer);
  }, [chosen]);
  return [chosen ?? modeOf(screen), setChosen] as const;
}

/** What the big screen shows under the picture. */
export function ModePicker({ server, playing, film }: Props) {
  const { screen, now } = playing;
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<Mode | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [current, setChosen] = useShownMode(screen);
  const possible = (mode: Mode) => mode === "off" || (film !== null && film[`${mode}Srt`] !== null);
  const change = async (mode: Mode) => {
    setAsked(null);
    setBusy(true);
    setNote(needsRestart(screen, mode) ? t.addingTracks : null);
    try {
      const result = await setMode(server, screen, mode, now);
      if (result === "done") setChosen(mode);
      setNote(result === "noKind" ? t.noKind : null);
    } catch (error) {
      const forbidden = error instanceof ServerError && error.status === 403;
      setNote(forbidden ? t.tracksForbidden : t.tracksFailed);
    } finally {
      setBusy(false);
    }
  };
  const press = (mode: Mode) => {
    if (needsRestart(screen, mode)) setAsked(mode);
    else void change(mode);
  };
  return (
    <fieldset className="modes" disabled={busy || !(screen.canControl || screen.hasLayer)}>
      <legend>{t.onScreen}</legend>
      <div>
        {MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={(asked ?? current) === mode}
            disabled={!possible(mode)}
            onClick={() => press(mode)}
          >
            {t[mode]}
          </button>
        ))}
      </div>
      {asked && (
        <p role="status">
          {t.addTracks}{" "}
          <button type="button" className="inline-action" onClick={() => void change(asked)}>
            {t[asked]}
          </button>
        </p>
      )}
      {!asked && !busy && current && isBehind(screen) && (
        <p role="status">
          {t.tvBehind}{" "}
          <button type="button" className="inline-action" onClick={() => void change(current)}>
            {t.updateTv}
          </button>
        </p>
      )}
      {screen.painting && !busy && <p role="status">{t.painting}</p>}
      {note && <p role="status">{note}</p>}
    </fieldset>
  );
}
