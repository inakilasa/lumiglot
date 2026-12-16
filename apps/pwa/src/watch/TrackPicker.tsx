import type { RankedCandidate, StoredTrack } from "@lumiglot/core";
import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import {
  downloadTrack,
  findTracks,
  type Selection,
  SUBTITLE_LANGS,
  selectionTitle,
  uploadTrack,
} from "./flow";
import { TaskStatus } from "./TaskStatus";
import { useTask } from "./useTask";

interface Props {
  selection: Selection;
  locale: string;
  t: Translate;
  onReady: (track: StoredTrack) => void;
}

function describe(ranked: RankedCandidate, t: Translate): string {
  const { candidate } = ranked;
  const parts = [candidate.release || t("watch.track.noName")];
  if (candidate.downloads !== undefined)
    parts.push(`${candidate.downloads} ${t("watch.track.downloads")}`);
  if (candidate.hearingImpaired) parts.push(t("watch.track.sdh"));
  if (candidate.fps) parts.push(`${candidate.fps} fps`);
  return parts.join(" · ");
}

export function TrackPicker({ selection, locale, t, onReady }: Props) {
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const [lang, setLang] = useState<string>("en");
  const [tracks, setTracks] = useState<RankedCandidate[] | null>(null);
  const { busy, error, detail, run } = useTask();

  const find = async () => {
    const found = await run(() => findTracks(selection, lang));
    if (found) setTracks(found);
  };
  const pick = async (ranked: RankedCandidate) => {
    const track = await run(() => downloadTrack(selection, ranked.candidate));
    if (track) onReady(track);
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    const track = await run(() => uploadTrack(file, lang, selectionTitle(selection)));
    if (track) onReady(track);
  };

  return (
    <div className="step">
      <label htmlFor="sub-lang">{t("watch.track.lang")}</label>
      <div className="actions">
        <select id="sub-lang" value={lang} onChange={(e) => setLang(e.target.value)}>
          {SUBTITLE_LANGS.map((code) => (
            <option key={code} value={code}>
              {names.of(code) ?? code}
            </option>
          ))}
        </select>
        <button type="button" disabled={busy} onClick={find}>
          {t("watch.track.find")}
        </button>
      </div>
      <TaskStatus busy={busy} error={error} detail={detail} t={t} />
      {tracks?.length === 0 && <p className="hint">{t("watch.track.none")}</p>}
      <ol className="choices">
        {tracks?.map((ranked, index) => (
          <li key={ranked.candidate.id}>
            <button type="button" disabled={busy} onClick={() => pick(ranked)}>
              {index === 0 && <strong>{t("watch.track.best")} </strong>}
              {describe(ranked, t)}
            </button>
          </li>
        ))}
      </ol>
      <label htmlFor="sub-file" className="upload">
        {t("watch.track.upload")}
      </label>
      <input
        id="sub-file"
        type="file"
        accept=".srt,.vtt"
        disabled={busy}
        onChange={(e) => upload(e.target.files?.[0])}
      />
    </div>
  );
}
