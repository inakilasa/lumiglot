import { useEffect, useState } from "react";
import { type Film, filmSchema } from "../shared/schemas";
import { type Server, ServerError } from "../shared/server";

const PREPARE_MS = 180_000;

export type FilmState =
  { status: "loading" | "noSubtitles" | "failed"; film: null } | { status: "ready"; film: Film };

/** The lines of the film that is playing; asked again when another film starts. */
export function useFilm(server: Server, itemId: string): FilmState {
  const [state, setState] = useState<FilmState>({ status: "loading", film: null });
  useEffect(() => {
    let stale = false;
    setState({ status: "loading", film: null });
    server.get(`Lumiglot/Films/${itemId}`, filmSchema, PREPARE_MS).then(
      (film) => {
        if (!stale) setState({ status: "ready", film });
      },
      (error: unknown) => {
        if (stale) return;
        const missing = error instanceof ServerError && error.status === 409;
        setState({ status: missing ? "noSubtitles" : "failed", film: null });
      },
    );
    return () => {
      stale = true;
    };
  }, [server, itemId]);
  return state;
}
