// The content script's side of the dictionary: asks the background, trusts nothing it gets back.
import { browser } from "wxt/browser";
import {
  type DataMessage,
  type GlossesReply,
  glossesReplySchema,
  type LookupReply,
  lookupReplySchema,
  saveReplySchema,
} from "../shared/messages";

export interface SaveRequest {
  lang: string;
  kind: "word" | "phrase";
  text: string;
  sentence: string;
  title: string | null;
  timestampMs: number | null;
}

export interface DataClient {
  lookup(lang: string, line: string, from: number, to: number): Promise<LookupReply>;
  glosses(lang: string, line: string): Promise<GlossesReply>;
  save(request: SaveRequest): Promise<boolean>;
}

const MAX_LINE = 2_000;

type Send = (message: DataMessage) => Promise<unknown>;

export function createDataClient(send: Send = (m) => browser.runtime.sendMessage(m)): DataClient {
  const ask = async (message: DataMessage): Promise<unknown> => {
    try {
      return await send(message);
    } catch {
      return undefined; // the extension was reloaded or the worker is gone
    }
  };
  return {
    async lookup(lang, line, from, to) {
      const reply = lookupReplySchema.safeParse(
        await ask({
          type: "lookup",
          lang,
          line: line.slice(0, MAX_LINE),
          from: Math.min(from, MAX_LINE),
          to: Math.min(to, MAX_LINE),
        }),
      );
      return reply.success ? reply.data : { status: "failed", results: [] };
    },
    async glosses(lang, line) {
      const reply = glossesReplySchema.safeParse(
        await ask({ type: "glosses", lang, line: line.slice(0, MAX_LINE) }),
      );
      return reply.success ? reply.data : { status: "failed", items: [] };
    },
    async save({ lang, kind, text, sentence, title, timestampMs }) {
      const reply = saveReplySchema.safeParse(
        await ask({
          type: "save-word",
          kind,
          lang,
          text,
          sentence: sentence.slice(0, 2_000),
          ...(title === null ? {} : { title: title.slice(0, 200) }),
          ...(timestampMs === null ? {} : { timestampMs }),
        }),
      );
      return reply.success && reply.data.ok;
    },
  };
}
