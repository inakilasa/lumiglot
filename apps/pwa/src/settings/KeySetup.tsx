import type { Translate } from "../i18n/i18n";
import { errorMessage, openSubtitles, testOpenSubtitles, testTmdb, tmdbProvider } from "./access";
import { KeyField } from "./KeyField";
import { TMDB_KEY, type useKeys } from "./useKeys";

type Keys = ReturnType<typeof useKeys>;

const STEPS = {
  tmdb: ["keys.tmdb.step1", "keys.tmdb.step2", "keys.tmdb.step3"],
  os: ["keys.os.step1", "keys.os.step2", "keys.os.step3"],
} as const;

/** One key, explained step by step, with Save, Test and Remove. Asked only when searching online. */
export function KeySetup({ which, keys, t }: { which: "tmdb" | "os"; keys: Keys; t: Translate }) {
  const tmdb = which === "tmdb";
  return (
    <div className="step">
      <p>{t(tmdb ? "keys.tmdb.why" : "keys.os.why")}</p>
      <ol className="key-steps">
        {STEPS[which].map((step) => (
          <li key={step}>{t(step)}</li>
        ))}
      </ol>
      {tmdb ? (
        <KeyField
          label={t("settings.tmdb.label")}
          help={t("settings.tmdb.help")}
          isSet={keys.hasTmdb}
          t={t}
          onSave={keys.saver(tmdbProvider.id, TMDB_KEY)}
          onRemove={keys.remover(tmdbProvider.id, TMDB_KEY)}
          onTest={testTmdb}
          errorOf={errorMessage}
        />
      ) : (
        <KeyField
          label={t("settings.os.label")}
          help={t("settings.os.help")}
          isSet={keys.hasOs}
          t={t}
          onSave={keys.saver(openSubtitles.id, "apiKey")}
          onRemove={keys.removeOpenSubtitlesKey}
          onTest={testOpenSubtitles}
          testOkKey="settings.os.testOk"
          errorOf={errorMessage}
        />
      )}
    </div>
  );
}
