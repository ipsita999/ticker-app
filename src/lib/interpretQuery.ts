import { z } from 'zod';
import { SECTOR_KEYS, INDUSTRIES, type SectorKey } from './sectors';

const Sector = z.enum(SECTOR_KEYS as [SectorKey, ...SectorKey[]]);
const Industry = z.enum(INDUSTRIES as [string, ...string[]]);
const Direction = z.enum(['up', 'down']);

// One schema per kind of question
const FilterIntent = z.object({
  intent: z.literal('filter'),
  sector: Sector.optional(),
  industry: Industry.optional(),   // an exact Finnhub label, e.g. "Banking"
  direction: Direction.optional(),
  threshold: z.number().positive().optional(),
});

const RankIntent = z.object({
  intent: z.literal('rank'),
  sector: Sector.optional(),
  industry: Industry.optional(),
  metric: z.enum(['changePercent', 'marketCap']),
  direction: Direction.optional(),        // omitted = biggest move either way
  limit: z.number().int().min(1).max(25), // marketCap: up = biggest
});

const LookupIntent = z.object({
  intent: z.literal('lookup'),
  symbol: z.string().regex(/^[A-Z.]{1,10}$/),
});

const KnowledgeIntent = z.object({
  intent: z.literal('knowledge'),
  answer: z.string().min(1).max(900),      // a short plain-English explanation
  followUp: z.string().max(80).optional(), // a data question the app CAN answer
});

const CategoryIntent = z.object({
  intent: z.literal('category'),
  label: z.string().min(1).max(40),        // "gold mining"
  note: z.string().max(240).optional(),    // the honest caveat
  symbols: z.array(z.string().regex(/^[A-Z.]{1,10}$/)).min(1).max(8),
});

const RefuseIntent = z.object({
  intent: z.literal('refuse'),
  symbol: z.string().regex(/^[A-Z.]{1,10}$/).optional(), // "should I buy AAPL" → offer AAPL
});

const UnsupportedIntent = z.object({
  intent: z.literal('unsupported'),
});

// The router's output: exactly one of the above, told apart by `intent`
const IntentSchema = z.discriminatedUnion('intent', [
  FilterIntent, RankIntent, LookupIntent, KnowledgeIntent, CategoryIntent, RefuseIntent, UnsupportedIntent,
]);

export type Intent = z.infer<typeof IntentSchema>;
export type FilterIntentT = z.infer<typeof FilterIntent>;
export type RankIntentT = z.infer<typeof RankIntent>;

export type InterpretResult =
  | { ok: true; intent: Intent }
  | { ok: false };

export function parseIntentResponse(raw: string): InterpretResult {
  // Step 1: strip markdown code fences the model sometimes adds
  const cleaned = raw.replace(/```json/g, '').replace(/```/g, '').trim();

  // Step 2: parse JSON
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false };
  }

  // Step 2b: models often write "field": null instead of leaving it out;
  // treat null as missing (must happen BEFORE Zod validates)
  if (parsed && typeof parsed === 'object') {
    for (const [key, value] of Object.entries(parsed)) {
      if (value === null) delete (parsed as Record<string, unknown>)[key];
    }
  }

  // Step 3: validate against the union.
  // Note: Zod drops any field not declared above, so a new field has to be
  // added here as well as in the prompt or it disappears silently.
  const result = IntentSchema.safeParse(parsed);
  if (!result.success) return { ok: false };
  return { ok: true, intent: result.data };
}