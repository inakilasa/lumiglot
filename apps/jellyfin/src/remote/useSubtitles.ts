import { useCallback, useEffect, useState } from "react";
import { t } from "../shared/i18n";
import { type Subtitles, subtitlesSchema } from "../shared/schemas";
import { type Server, ServerError } from "../shared/server";

/** Reading a track from inside a big video may take minutes the first time. */
export const READ_MS = 180_000;

const REASONS: Record<string, string> = {
  "missing-key": t.needsKey,
  "bad-key": t.badKey,
  "bad-login": t.badLogin,
  quota: t.quota,
  busy: t.siteBusy,
  unreachable: t.siteAway,
  "not-subtitles": t.notSubtitles,
};

export function reason(error: unknown): string {
  if (!(error instanceof ServerError)) return t.changeFailed;
  return error.status === 403 ? t.tracksForbidden : (REASONS[error.code] ?? t.changeFailed);
}

export interface SubtitleActions {
  data: Subtitles | null;
  busy: boolean;
  problem: string | null;
  /** Sends a change for this film; true when it was made. */
  change: (path: string, body: object) => Promise<boolean>;
  /** Saves or forgets the person's own key. */
  account: (path: "Account" | "Account/Forget", body: object) => Promise<boolean>;
}

/** The subtitles a film has and the ones chosen for it. */
export function useSubtitles(server: Server, itemId: string): SubtitleActions {
  const [data, setData] = useState<Subtitles | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const base = `Lumiglot/Films/${itemId}/Subtitles`;
  const load = useCallback(
    async () => setData(await server.get(base, subtitlesSchema)),
    [server, base],
  );
  useEffect(() => {
    load().catch((error: unknown) => setProblem(reason(error)));
  }, [load]);
  const run = useCallback(
    async (path: string, body: object) => {
      setBusy(true);
      setProblem(null);
      try {
        await server.send(path, body, READ_MS);
        await load();
        return true;
      } catch (error) {
        setProblem(reason(error));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [server, load],
  );
  return {
    data,
    busy,
    problem,
    change: (path, body) => run(`${base}/${path}`, body),
    account: (path, body) => run(`Lumiglot/${path}`, body),
  };
}
