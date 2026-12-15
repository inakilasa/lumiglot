import { z } from "zod";

export const JSON_LIMITS = { maxChars: 64 * 1024, maxDepth: 20 } as const;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Why `value` is not small, plain JSON (iterative, so deep input cannot overflow the stack). */
function jsonProblem(value: unknown): string | undefined {
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  let budget = JSON_LIMITS.maxChars;
  while (stack.length > 0) {
    const item = stack.pop() as { value: unknown; depth: number };
    if (item.depth > JSON_LIMITS.maxDepth) return "too deep";
    const v = item.value;
    if (v === null || typeof v === "boolean") budget -= 5;
    else if (typeof v === "number") {
      if (!Number.isFinite(v)) return "not a finite number";
      budget -= 24;
    } else if (typeof v === "string") budget -= v.length + 2;
    else if (Array.isArray(v)) {
      budget -= v.length + 2;
      for (const child of v) stack.push({ value: child, depth: item.depth + 1 });
    } else if (typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
      for (const [key, child] of Object.entries(v)) {
        if (FORBIDDEN_KEYS.has(key)) return `forbidden key "${key}"`;
        budget -= key.length + 4;
        stack.push({ value: child, depth: item.depth + 1 });
      }
    } else return "not JSON";
    if (budget < 0) return "too large";
  }
  return undefined;
}

/** Plain JSON data, at most ~64 KB and 20 levels deep, without prototype-related keys. */
export const boundedJson = z.unknown().superRefine((value, ctx) => {
  const problem = jsonProblem(value);
  if (problem) ctx.addIssue({ code: "custom", message: `Invalid JSON data: ${problem}` });
});
