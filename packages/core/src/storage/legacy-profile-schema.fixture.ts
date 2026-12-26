// Frozen copy of the profile schema at tag `antes-del-rediseno` (31b8e3c), verbatim.
// Used only by tests: records written by the redesigned app must still open in that version.
// Do not edit it to match the current schema; that would defeat the test.
import { z } from "zod";

const id = z.string().min(1).max(512);
const lang = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/);
const text = (max: number) => z.string().max(max);

const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export const legacyProfileSchema = z.object({
  id,
  targetLang: lang,
  nativeLang: lang,
  cefr: z.enum(CEFR_LEVELS),
  priorities: z.array(text(64)).max(50),
  display: z.object({
    bilingual: z.boolean(),
    fontScale: z.number().min(0.5).max(3),
    /** Size on a linked subtitle screen (M7c-T5b), apart from the phone's; absent = 1. */
    screenFontScale: z.number().min(0.5).max(3).optional(),
    /** Optional so profiles and backups from before M3-T6 stay valid; absent = on. */
    highlight: z.boolean().optional(),
    previousLine: z.boolean().optional(),
    /** Legacy (M7b-T2): no longer read; the black view is manual and never stored (M7b-T4). Kept so old profiles and backups load. */
    focus: z.boolean().optional(),
    /** How the native-language line is shown (M6-T2); optional so older profiles stay valid; absent = auto (M6-T3). */
    nativeMode: z.enum(["auto", "always", "blur", "hidden", "off"]).optional(),
    /** Subtitle mode (M7c-T1); absent = the behaviour from before the modes (native line + glossary strip). */
    subtitleMode: z.enum(["original", "native", "hardWords"]).optional(),
    /** Blind listening (M9-T2): the phone hides the lines until asked; absent = off. */
    blind: z.boolean().optional(),
  }),
});
