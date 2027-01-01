import { useState } from "react";
import { t } from "../shared/i18n";
import { type Role, type Subtitles, sampleSchema, type Track } from "../shared/schemas";
import type { Server } from "../shared/server";
import { readSubtitleFile } from "./read-file";
import { SearchSubtitles } from "./SearchSubtitles";
import { trackDetail, trackName } from "./track-names";
import { READ_MS, reason, type SubtitleActions } from "./useSubtitles";

interface Props {
  server: Server;
  itemId: string;
  role: Role;
  data: Subtitles;
  actions: SubtitleActions;
  onDone: () => void;
}

/** One track of the film, with a look at what it says. */
function TrackItem({
  track,
  isUsed,
  look,
  onUse,
}: {
  track: Track;
  isUsed: boolean;
  look: () => Promise<string[]>;
  onUse: () => void;
}) {
  const [sample, setSample] = useState<string | null>(null);
  const show = () => {
    setSample(t.looking);
    look().then(
      (lines) => setSample(lines.join("\n") || t.notSubtitles),
      (error: unknown) => setSample(reason(error)),
    );
  };
  return (
    <li>
      <div>
        <strong>{trackName(track)}</strong>
        <p>{trackDetail(track)}</p>
        {sample !== null && <p className="sample">{sample}</p>}
        {track.readable && sample === null && (
          <button type="button" className="inline-action" onClick={show}>
            {t.seeLines}
          </button>
        )}
      </div>
      {track.readable && (
        <button type="button" aria-pressed={isUsed} onClick={onUse}>
          {isUsed ? t.inUse : t.use}
        </button>
      )}
    </li>
  );
}

interface FilmTracksProps {
  role: Role;
  data: Subtitles;
  look: (key: string) => Promise<string[]>;
  onUse: (choice: { kind: "track" | "auto" | "none"; key?: string }) => void;
}

function FilmTracks({ role, data, look, onUse }: FilmTracksProps) {
  const source = data[role];
  return (
    <>
      <h3>{t.fromFilm}</h3>
      {data.tracks.length === 0 && <p>{t.filmHasNone}</p>}
      <ul>
        {data.tracks.map((track) => (
          <TrackItem
            key={track.key}
            track={track}
            isUsed={source?.kind === "track" && source.key === track.key}
            look={() => look(track.key)}
            onUse={() => onUse({ kind: "track", key: track.key })}
          />
        ))}
      </ul>
      <div className="row">
        {source && !source.automatic && (
          <button type="button" onClick={() => onUse({ kind: "auto" })}>
            {t.automatic}
          </button>
        )}
        {role === "native" && source && (
          <button type="button" onClick={() => onUse({ kind: "none" })}>
            {t.withoutThem}
          </button>
        )}
      </div>
    </>
  );
}

function FilePicker({ onFile }: { onFile: (file: File) => void }) {
  return (
    <>
      <h3>{t.fromPhone}</h3>
      <label className="file-action">
        {t.pickFile}
        <input
          type="file"
          accept=".srt,.vtt"
          onChange={({ target }) => {
            const file = target.files?.[0];
            // So that the same file can be picked again.
            target.value = "";
            if (file) onFile(file);
          }}
        />
      </label>
    </>
  );
}

/** Where the subtitles for one of the two roles come from: the film, the internet or this phone. */
export function ChooseSubtitles({ server, itemId, role, data, actions, onDone }: Props) {
  const { busy, problem, change } = actions;
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const use = async (path: string, body: object) => {
    setFileProblem(null);
    if (await change(path, { role, ...body })) onDone();
  };
  const upload = async (file: File) => {
    const text = await readSubtitleFile(file);
    if (text === null) setFileProblem(t.notSubtitles);
    else await use("File", { name: file.name.slice(0, 255), text });
  };
  return (
    <section className="list">
      <button type="button" className="quiet back-action" onClick={onDone}>
        {t.goBack}
      </button>
      <h2>{t[role]}</h2>
      {busy && <p role="status">{t.working}</p>}
      {(fileProblem ?? problem) && <p role="alert">{fileProblem ?? problem}</p>}
      <fieldset disabled={busy}>
        <FilmTracks
          role={role}
          data={data}
          look={(key) =>
            server.get(`Lumiglot/Films/${itemId}/Subtitles/${key}/Sample`, sampleSchema, READ_MS)
          }
          onUse={(choice) => void use("Choice", choice)}
        />
        <SearchSubtitles
          server={server}
          itemId={itemId}
          role={role}
          data={data}
          actions={actions}
          onUse={(found) =>
            void use("Download", { id: found.id, name: found.release.slice(0, 255) || t.fromNet })
          }
        />
        <FilePicker onFile={(file) => void upload(file)} />
      </fieldset>
    </section>
  );
}
