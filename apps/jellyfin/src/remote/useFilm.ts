import { useEffect, useMemo, useState } from "react";
import { moveFilm } from "../shared/lines";
import { type Film, filmSchema, type Screen } from "../shared/schemas";
import { type Server, ServerError } from "../shared/server";

const PREPARE_MS = 180_000;
const RETRY_MS = 35_000;

export type FilmState =
  { status: "loading" | "noSubtitles" | "failed"; film: null } | { status: "ready"; film: Film };

/** The lines of the film that is playing; asked again for another film or other subtitles. */
export function useFilm(server: Server, { itemId, edition, offsetMs }: Screen): FilmState {
  const [state, setState] = useState<FilmState>({ status: "loading", film: null });
  // biome-ignore lint/correctness/useExhaustiveDependencies: another edition is another answer
  useEffect(() => {
    let stale = false;
    let timer = 0;
    setState({ status: "loading", film: null });
    const ask = () =>
      server.get(`Lumiglot/Films/${itemId}`, filmSchema, PREPARE_MS).then(
        (film) => {
          if (!stale) setState({ status: "ready", film });
        },
        (error: unknown) => {
          if (stale) return;
          const missing = error instanceof ServerError && error.status === 409;
          setState({ status: missing ? "noSubtitles" : "failed", film: null });
          if (!missing) timer = window.setTimeout(ask, RETRY_MS);
        },
      );
    void ask();
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [server, itemId, edition]);
  return useMemo(
    () => (state.status === "ready" ? { ...state, film: moveFilm(state.film, offsetMs) } : state),
    [state, offsetMs],
  );
}
