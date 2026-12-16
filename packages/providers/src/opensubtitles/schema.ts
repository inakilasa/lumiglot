// zod shapes for the parts of OpenSubtitles REST v1 responses Lumiglot uses.
import { z } from "zod";

const count = z.number().int().nonnegative();

const subtitle = z.object({
  id: z.string().max(40),
  attributes: z.object({
    language: z.string().max(16).nullable().optional(),
    release: z.string().max(500).nullable().optional(),
    fps: z.number().nonnegative().nullable().optional(),
    download_count: count.nullable().optional(),
    ratings: z.number().min(0).max(10).nullable().optional(),
    hearing_impaired: z.boolean().nullable().optional(),
    files: z.array(z.object({ file_id: z.number().int().positive() })).max(20),
  }),
});

export const searchSchema = z.object({ data: z.array(subtitle).max(200) });

export const downloadSchema = z.object({
  link: z.string().url().max(1024),
  remaining: z.number().int().optional(),
});

export const loginSchema = z.object({ token: z.string().min(1).max(4096) });

export type SearchItem = z.infer<typeof subtitle>;
