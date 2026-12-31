import { useCallback, useEffect, useMemo, useState } from "react";
import { type WordList, wordListSchema } from "../shared/schemas";
import type { Server } from "../shared/server";

export interface NewWord {
  text: string;
  meaning: string;
  sentence: string;
  title: string;
  timestampMs: number;
}

export interface Words {
  list: WordList;
  known: ReadonlySet<string>;
  save: (word: NewWord) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setKnown: (key: string, known: boolean) => Promise<void>;
}

/** This person's saved and known words, kept on their own server. */
export function useWords(server: Server): Words {
  const [list, setList] = useState<WordList>({ saved: [], known: [] });
  useEffect(() => {
    server.get("Lumiglot/Words", wordListSchema).then(setList, () => undefined);
  }, [server]);
  const known = useMemo(() => new Set(list.known), [list]);
  const save = useCallback(
    async (word: NewWord) => setList(await server.post("Lumiglot/Words", word, wordListSchema)),
    [server],
  );
  const remove = useCallback(
    async (id: string) =>
      setList(await server.remove(`Lumiglot/Words/${encodeURIComponent(id)}`, wordListSchema)),
    [server],
  );
  const setKnown = useCallback(
    async (key: string, isKnown: boolean) =>
      setList(await server.post("Lumiglot/Known", { key, known: isKnown }, wordListSchema)),
    [server],
  );
  return { list, known, save, remove, setKnown };
}
