import { type FormEvent, useState } from "react";
import { t } from "../shared/i18n";
import { type Found, foundSchema, type Role, type Subtitles } from "../shared/schemas";
import type { Server } from "../shared/server";
import { KeyForm } from "./KeyForm";
import { reason, type SubtitleActions } from "./useSubtitles";

const SEARCH_MS = 45_000;

interface Props {
  server: Server;
  itemId: string;
  role: Role;
  data: Subtitles;
  actions: SubtitleActions;
  onUse: (found: Found) => void;
}

const detail = ({ source, downloads, hearingImpaired }: Found) =>
  [
    source,
    downloads == null ? null : `${downloads.toLocaleString()} ${t.downloads}`,
    hearingImpaired && t.hearingImpaired,
  ]
    .filter(Boolean)
    .join(" · ");

function useSearch(server: Server, itemId: string, role: Role) {
  const [title, setTitle] = useState("");
  const [results, setResults] = useState<Found[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const search = async (event: FormEvent) => {
    event.preventDefault();
    setResults(null);
    setNote(t.looking);
    const query = new URLSearchParams({ role, title: title.trim() });
    try {
      const path = `Lumiglot/Films/${itemId}/Subtitles/Search?${query}`;
      const found = await server.get(path, foundSchema, SEARCH_MS);
      setResults(found);
      setNote(found.length === 0 ? t.nothingFound : null);
    } catch (error) {
      setNote(reason(error));
    }
  };
  return { title, setTitle, results, note, search };
}

/** Subtitles from the internet, for the film itself or for a title the person writes. */
export function SearchSubtitles({ server, itemId, role, data, actions, onUse }: Props) {
  const { title, setTitle, results, note, search } = useSearch(server, itemId, role);
  const canSearch = data.hasKey || data.serverSearch;
  return (
    <>
      <h3>{t.fromNet}</h3>
      {canSearch && (
        <form onSubmit={(event) => void search(event)}>
          <label>
            {t.otherTitle}
            <input
              type="search"
              value={title}
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <button type="submit" className="main-action">
            {t.search}
          </button>
        </form>
      )}
      {note && <p role="status">{note}</p>}
      <ul>
        {results?.map((found) => (
          <li key={found.id}>
            <div>
              <span className="release">{found.release || t.noName}</span>
              <p>{detail(found)}</p>
            </div>
            <button type="button" onClick={() => onUse(found)}>
              {t.use}
            </button>
          </li>
        ))}
      </ul>
      <KeyForm data={data} actions={actions} isOpen={!canSearch} />
    </>
  );
}
