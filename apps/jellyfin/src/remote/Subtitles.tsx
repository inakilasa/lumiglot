import { useState } from "react";
import { t } from "../shared/i18n";
import { type Film, ROLES, type Role } from "../shared/schemas";
import { ChooseSubtitles } from "./ChooseSubtitles";
import type { FilmProps } from "./film-props";
import { KeyForm } from "./KeyForm";
import { ModePicker } from "./ModePicker";
import { Timing } from "./Timing";
import { languageName, sourceName } from "./track-names";
import { useSubtitles } from "./useSubtitles";

/** Which subtitles the film is studied with, and whether they are on time. */
export function Subtitles({ server, playing, film }: FilmProps & { film: Film | null }) {
  const { screen } = playing;
  const actions = useSubtitles(server, screen.itemId);
  const [role, setRole] = useState<Role | null>(null);
  const { data, problem } = actions;
  if (!data) {
    return (
      <section className="list">
        <h2>{t.tabSubtitles}</h2>
        <p role="status">{problem ?? t.looking}</p>
      </section>
    );
  }
  if (role) {
    return (
      <ChooseSubtitles
        key={role}
        server={server}
        itemId={screen.itemId}
        role={role}
        data={data}
        actions={actions}
        onDone={() => setRole(null)}
      />
    );
  }
  const language = { study: data.studyLang, native: data.nativeLang };
  return (
    <section className="list">
      <h2>{t.tabSubtitles}</h2>
      {!data.canManage && <p>{t.tracksForbidden}</p>}
      <ul>
        {ROLES.map((name) => (
          <li key={name}>
            <div>
              <strong>
                {t[name]} ({languageName(language[name])})
              </strong>
              <p>{sourceName(data[name], data.tracks)}</p>
            </div>
            <button type="button" disabled={!data.canManage} onClick={() => setRole(name)}>
              {data[name] ? t.change : t.choose}
            </button>
          </li>
        ))}
      </ul>
      {data.study && <ModePicker server={server} playing={playing} film={film} />}
      {film && data.canManage && (
        <Timing playing={playing} film={film} savedMs={data.offsetMs} actions={actions} />
      )}
      {!data.canManage && data.hasKey && <KeyForm data={data} actions={actions} isOpen={false} />}
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}
