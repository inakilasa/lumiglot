import type { StoredTrack } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import { NoTrackFound, type Selection } from "./flow";
import { downloadNativeTrack, findNativeTracks, uploadNativeTrack } from "./native";
import { TaskStatus } from "./TaskStatus";
import { useTask } from "./useTask";

interface Props {
  track: StoredTrack;
  selection: Selection;
  nativeLang: string;
  locale: string;
  t: Translate;
  onChange: (track: StoredTrack) => void;
}

function displayName(locale: string, code: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Optional step after the main track: add the learner's-language subtitles, aligned to it. */
export function NativeStep({ track, selection, nativeLang, locale, t, onChange }: Props) {
  const { busy, error, detail, run } = useTask();
  const language = displayName(locale, nativeLang);

  const addBest = async () => {
    const next = await run(async () => {
      const [best] = await findNativeTracks(selection, nativeLang);
      if (!best) throw new NoTrackFound();
      return downloadNativeTrack(track, best.candidate);
    });
    if (next) onChange(next);
  };
  const upload = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = ""; // choosing the same file again after an error must still fire onChange
    if (!file) return;
    const next = await run(() => uploadNativeTrack(track, file, nativeLang));
    if (next) onChange(next);
  };

  if (track.native)
    return (
      <p role="status" className="feedback ok">
        {t("watch.native.ready")} {track.native.lines.length} {t("watch.native.lines")}
      </p>
    );
  return (
    <div className="step">
      <p className="hint">
        {t("watch.native.hint")} {language}
      </p>
      <button type="button" disabled={busy} onClick={addBest}>
        {t("watch.native.add")}
      </button>
      <label htmlFor="native-file" className="upload">
        {t("watch.native.upload")}
      </label>
      <input
        id="native-file"
        type="file"
        accept=".srt,.vtt"
        disabled={busy}
        onChange={(e) => upload(e.target)}
      />
      <TaskStatus busy={busy} error={error} detail={detail} t={t} />
    </div>
  );
}
