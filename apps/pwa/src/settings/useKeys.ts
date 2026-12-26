import { useCallback, useEffect, useState } from "react";
import {
  keyStore,
  type OpenSubtitlesSession,
  openSubtitles,
  openSubtitlesSession,
  tmdbProvider,
} from "./access";

export const TMDB_KEY = "readAccessToken";

/** Which keys are stored on this device (never their values), and saving/removing them. */
export function useKeys() {
  const [tmdbSet, setTmdbSet] = useState<string[]>([]);
  const [osSet, setOsSet] = useState<string[]>([]);
  const [session, setSession] = useState<OpenSubtitlesSession>({ loggedIn: false });
  const [storageError, setStorageError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setTmdbSet(await keyStore().status(tmdbProvider.id));
      setOsSet(await keyStore().status(openSubtitles.id));
      setSession(await openSubtitlesSession());
      setStorageError(false);
    } catch {
      setStorageError(true);
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saver = (providerId: string, name: string) => async (value: string) => {
    await keyStore().save(providerId, name, value);
    await refresh();
  };
  const remover = (providerId: string, name: string) => async () => {
    await keyStore().remove(providerId, name);
    await refresh();
  };
  const removeOpenSubtitlesKey = async () => {
    // A login token without its API key is useless and would linger: drop both.
    await keyStore().remove(openSubtitles.id, "loginToken");
    await remover(openSubtitles.id, "apiKey")();
  };

  return {
    loaded,
    storageError,
    session,
    hasTmdb: tmdbSet.includes(TMDB_KEY),
    hasOs: osSet.includes("apiKey"),
    refresh,
    saver,
    remover,
    removeOpenSubtitlesKey,
  };
}
