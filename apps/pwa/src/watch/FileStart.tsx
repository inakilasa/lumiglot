import type { Profile, StoredTrack } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import { BeforeWatching } from "../chapter/BeforeWatching";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import { uploadTrack } from "./flow";
import { languageLabel } from "./language-name";
import { uploadNativeTrack } from "./native";
import { defaultStudyLang, readLastLang, rememberLang, SUBTITLE_LANGS } from "./study-lang";
import { TaskStatus } from "./TaskStatus";
import { useTask } from "./useTask";

/** "film.en.srt" → "film": the name shown and kept in the history. */
export function titleFromFileName(name: string): string {
  const bare = name.replace(/\.(srt|vtt)$/i, "").replace(/\.[a-z]{2,3}$/i, "");
  return bare.replace(/[._]+/g, " ").trim() || name;
}

interface Props {
  profile: Profile;
  locale: string;
  t: Translate;
  onOpen: (track: StoredTrack) => void;
  /** Learn its words first, then the player. */
  onPrepare: (track: StoredTrack) => void;
  onBack: () => void;
}

/** "I have a subtitle file": no key, no title search; works offline. */
export function FileStart({ profile, locale, t, onOpen, onPrepare, onBack }: Props) {
  const [lang, setLang] = useState<string>(() =>
    defaultStudyLang(profile.targetLang, readLastLang()),
  );
  const [track, setTrack] = useState<StoredTrack | null>(null);
  const { busy, error, detail, run } = useTask();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const wantsNative = profile.nativeLang.slice(0, 2) !== lang.slice(0, 2);

  const pick = async (input: HTMLInputElement, native: boolean) => {
    const file = input.files?.[0];
    input.value = ""; // the same file again after an error must still fire
    if (!file) return;
    const next = await run(() =>
      native && track
        ? uploadNativeTrack(track, file, profile.nativeLang)
        : uploadTrack(file, lang, titleFromFileName(file.name)),
    );
    if (!next) return;
    rememberLang(next.lang);
    setTrack(next);
  };

  return (
    <section className="screen" aria-labelledby="file-title">
      <h2 id="file-title" ref={heading} tabIndex={-1}>
        {t("file.title")}
      </h2>
      <p className="hint">{t("file.help")}</p>
      <label htmlFor="file-lang">{t("watch.track.lang")}</label>
      <select id="file-lang" value={lang} disabled={busy} onChange={(e) => setLang(e.target.value)}>
        {SUBTITLE_LANGS.map((code) => (
          <option key={code} value={code}>
            {languageLabel(locale, code)}
          </option>
        ))}
      </select>
      <label className="file-button">
        <Icon name="file" />
        {t(track ? "file.other" : "file.choose")}
        <input
          type="file"
          accept=".srt,.vtt"
          disabled={busy}
          onChange={(e) => pick(e.target, false)}
        />
      </label>
      <TaskStatus busy={busy} error={error} detail={detail} t={t} />
      {track && (
        <div className="step">
          <p role="status" className="feedback ok">
            {t("file.ready")} {track.cues.length} {t("watch.lines")}
          </p>
          <BeforeWatching
            track={track}
            profile={profile}
            onPrepare={() => onPrepare(track)}
            t={t}
          />
          {wantsNative &&
            (track.native ? (
              <p className="feedback ok">
                {t("watch.native.ready")} {track.native.lines.length} {t("watch.native.lines")}
              </p>
            ) : (
              <label className="file-button">
                <Icon name="file" />
                {t("watch.native.upload")}
                <input
                  type="file"
                  accept=".srt,.vtt"
                  disabled={busy}
                  onChange={(e) => pick(e.target, true)}
                />
              </label>
            ))}
          <button type="button" className="primary" onClick={() => onOpen(track)}>
            {t("watch.openPlayer")}
          </button>
        </div>
      )}
      <button type="button" className="quiet" onClick={onBack}>
        <Icon name="back" />
        {t("file.back")}
      </button>
    </section>
  );
}
