import { z } from 'zod';

// The schema: what a valid filter looks like at runtime
const FilterSchema = z.object({
  sector: z.string().optional(),
  direction: z.enum(['up', 'down']).optional(),
  threshold: z.number().optional(),
});

// TypeScript type derived FROM the schema — one source of truth
export type Filter = z.infer<typeof FilterSchema>;

// Result type: either we got a valid filter, or we couldn't
export type InterpretResult =
  | { ok: true; filter: Filter }
  | { ok: false };

export function parseFilterResponse(raw: string): InterpretResult {
  // Step 1: strip markdown code fences the model sometimes adds
  const cleaned = raw
    .replace(/```json/g, '')
    .replace(/```/g, '')
    .trim();

  // Step 2: try to parse it as JSON (might not be valid)
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false };
  }

  // Step 3: validate the shape with Zod
  const result = FilterSchema.safeParse(parsed);
  if (!result.success) {
    return { ok: false };
  }

  return { ok: true, filter: result.data };
}