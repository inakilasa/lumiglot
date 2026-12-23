import { ASR_MODEL_IDS, type AsrModelId, asrModel } from "@lumiglot/sync";
import { z } from "zod";
import { type CrashStage, crashStage } from "../crash-guard";
import { SPEECH_CODE_VERSION } from "./fit-table";

/** localStorage key of what happened with each speech model on this device (ADR-0008). */
export const HISTORY_KEY = "lumiglot.asr-history";

const modelId = z.enum(ASR_MODEL_IDS);
const choiceSchema = z.union([modelId, z.literal("none")]);
const record = z
  .object({
    model: modelId,
    /** The page probably died with this model in memory (kept across versions). */
    crash: crashStage.optional(),
    /** Measured window time ÷ audio length when it could not keep up, per speech-code version. */
    slow: z
      .record(z.string().max(20), z.number().min(0).max(100))
      .refine((o) => Object.keys(o).length <= 4)
      .optional(),
  })
  .strict();
/** The user's own choice per film language ("none": sound pattern only). */
const manualSchema = z.record(z.string().regex(/^[a-z]{2,3}$/), choiceSchema);
type Record_ = z.infer<typeof record>;
interface Stored {
  readonly v: 1;
  readonly records: readonly Record_[];
  readonly manual?: z.infer<typeof manualSchema>;
}
const envelope = z.object({
  v: z.literal(1),
  records: z.array(z.unknown()).max(10),
  manual: z.unknown().optional(),
});

const EMPTY: Stored = { v: 1, records: [] };

/**
 * Each part is checked on its own: a broken manual choice or slow mark never erases a crash
 * record (which keeps a model that killed the page from being picked again).
 */
function parseStored(raw: unknown): Stored {
  const outer = envelope.safeParse(raw);
  if (!outer.success) return EMPTY;
  const records: Record_[] = [];
  for (const item of outer.data.records) {
    const parsed = record.safeParse(item);
    if (parsed.success && !records.some((r) => r.model === parsed.data.model)) {
      records.push(parsed.data);
    }
  }
  const manual = manualSchema.safeParse(outer.data.manual);
  return { v: 1, records, ...(manual.success ? { manual: manual.data } : {}) };
}
export type ManualChoice = z.infer<typeof choiceSchema>;

/** What the chooser needs to know about one model on this device. */
export interface ModelHistory {
  readonly crashed?: CrashStage;
  /** Measured ratio of the current speech-code version, when it was too slow. */
  readonly slow?: number;
}
export type HistoryView = Readonly<Partial<Record<AsrModelId, ModelHistory>>>;

export interface FitHistory {
  view(): HistoryView;
  recordCrash(model: AsrModelId, stage: CrashStage): void;
  /** "Try again": forget the crash of `model`. */
  clearCrash(model: AsrModelId): void;
  markSlow(model: AsrModelId, ratio: number): void;
  manual(language: string): ManualChoice | undefined;
  /** `undefined` goes back to the app's own choice. */
  setManual(language: string, choice: ManualChoice | undefined): void;
}

const MAX_MANUAL = 20;
const primary = (tag: string) => (tag.split("-")[0] ?? "").toLowerCase();

export function createFitHistory(
  storage: Pick<Storage, "getItem" | "setItem">,
  version: string = SPEECH_CODE_VERSION,
): FitHistory {
  const read = (): Stored => {
    try {
      const raw = storage.getItem(HISTORY_KEY);
      return raw === null ? EMPTY : parseStored(JSON.parse(raw));
    } catch {
      return EMPTY; // unreadable or blocked: no history, the estimate alone decides
    }
  };
  const write = (next: Stored) => {
    try {
      storage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // blocked storage: remembered for nothing, never a failure
    }
  };
  const update = (model: AsrModelId, change: (r: Record_) => Record_) => {
    const now = read();
    const old = now.records.find((r) => r.model === model) ?? { model };
    const others = now.records.filter((r) => r.model !== model);
    write({ ...now, records: [...others, change(old)] });
  };
  return {
    view() {
      const view: Partial<Record<AsrModelId, ModelHistory>> = {};
      for (const r of read().records) {
        const slow = r.slow?.[version];
        view[r.model] = {
          ...(r.crash ? { crashed: r.crash } : {}),
          ...(slow !== undefined ? { slow } : {}),
        };
      }
      return view;
    },
    recordCrash: (model, stage) => update(model, (r) => ({ ...r, crash: stage })),
    clearCrash: (model) => update(model, ({ crash: _, ...rest }) => rest),
    markSlow: (model, ratio) =>
      update(model, (r) => ({
        ...r,
        slow: { [version]: Math.min(100, Math.round(ratio * 100) / 100) },
      })),
    manual: (language) => read().manual?.[primary(language)],
    setManual(language, choice) {
      const now = read();
      const lang = primary(language);
      if (!/^[a-z]{2,3}$/.test(lang)) return;
      const { [lang]: _, ...rest } = now.manual ?? {};
      const kept = Object.entries(rest).slice(1 - MAX_MANUAL);
      const manual = Object.fromEntries(choice ? [...kept, [lang, choice]] : kept);
      write({ ...now, manual });
    },
  };
}

/**
 * Where a mark found at page load goes. A mark naming its model goes to that model. A mark from
 * before M7b-T10 (stage only) goes to Whisper if it is installed (the only model with a known
 * crash on the iPhone), else to the only installed model; else it is dropped (nothing to protect).
 */
export function crashOwner(
  model: AsrModelId | undefined,
  installed: readonly AsrModelId[],
): AsrModelId | undefined {
  if (model) return model;
  const whisper = installed.find((id) => asrModel(id).family === "whisper");
  return whisper ?? (installed.length === 1 ? installed[0] : undefined);
}
