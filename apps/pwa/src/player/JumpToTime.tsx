import { jumpTimeFromParts } from "@lumiglot/core";
import { useState } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";

const FIELDS = [
  { name: "hours", label: "player.hours" },
  { name: "minutes", label: "player.minutes" },
  { name: "seconds", label: "player.seconds" },
] as const satisfies readonly { name: string; label: MessageKey }[];

type Parts = Record<(typeof FIELDS)[number]["name"], string>;
const EMPTY: Parts = { hours: "", minutes: "", seconds: "" };

/** h / min / s fields: the phone's numeric keypad has no ":", so no typing "1:05:30". */
export function JumpToTime({ t, onSeek }: { t: Translate; onSeek: (mediaMs: number) => void }) {
  const [parts, setParts] = useState<Parts>(EMPTY);
  const [invalid, setInvalid] = useState(false);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const ms = jumpTimeFromParts(parts);
    setInvalid(ms === null);
    if (ms === null) return;
    onSeek(ms);
    setParts(EMPTY);
  };
  const empty = Object.values(parts).every((v) => v.trim() === "");

  return (
    <form className="jump" onSubmit={submit}>
      <fieldset>
        <legend>{t("player.jumpLabel")}</legend>
        <div className="actions">
          {FIELDS.map(({ name, label }) => (
            <label key={name} className="time-part">
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                size={3}
                aria-invalid={invalid}
                aria-describedby="jump-help"
                value={parts[name]}
                onChange={(e) => {
                  setInvalid(false);
                  setParts((p) => ({ ...p, [name]: e.target.value }));
                }}
              />
              {t(label)}
            </label>
          ))}
          <button type="submit" disabled={empty}>
            {t("player.jump")}
          </button>
        </div>
      </fieldset>
      <p
        id="jump-help"
        role={invalid ? "alert" : undefined}
        className={invalid ? "feedback error" : "hint"}
      >
        {t(invalid ? "player.jumpInvalid" : "player.jumpHelp")}
      </p>
    </form>
  );
}
