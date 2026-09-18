import { describe, it, expect } from 'vitest';
import { parseFilterResponse } from './interpretQuery';

describe('parseFilterResponse', () => {
  it('parses clean JSON', () => {
    const result = parseFilterResponse('{"sector":"technology","direction":"down","threshold":5}');
    expect(result).toEqual({
      ok: true,
      filter: { sector: 'technology', direction: 'down', threshold: 5 },
    });
  });

  it('strips markdown fences the model adds', () => {
    const raw = '```json\n{"direction":"up"}\n```';
    const result = parseFilterResponse(raw);
    expect(result).toEqual({ ok: true, filter: { direction: 'up' } });
  });

  it('rejects invalid JSON', () => {
    expect(parseFilterResponse('not json at all')).toEqual({ ok: false });
  });

  it('rejects a bad direction value', () => {
    const result = parseFilterResponse('{"direction":"sideways"}');
    expect(result).toEqual({ ok: false });
  });
});