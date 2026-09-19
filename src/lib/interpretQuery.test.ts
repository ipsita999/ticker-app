import { parseIntentResponse } from './interpretQuery';

describe('parseIntentResponse', () => {
  it('parses a filter intent', () => {
    const r = parseIntentResponse('{"intent":"filter","sector":"technology","direction":"down"}');
    expect(r).toEqual({ ok: true, intent: { intent: 'filter', sector: 'technology', direction: 'down' } });
  });

  it('parses a lookup intent', () => {
    const r = parseIntentResponse('{"intent":"lookup","symbol":"AMZN"}');
    expect(r).toEqual({ ok: true, intent: { intent: 'lookup', symbol: 'AMZN' } });
  });

  it('strips markdown fences', () => {
    const r = parseIntentResponse('```json\n{"intent":"unsupported"}\n```');
    expect(r).toEqual({ ok: true, intent: { intent: 'unsupported' } });
  });

  it('rejects an unknown intent', () => {
    expect(parseIntentResponse('{"intent":"buy_everything"}')).toEqual({ ok: false });
  });

  it('rejects a sector that is not one of the keys', () => {
    expect(parseIntentResponse('{"intent":"filter","sector":"tech"}')).toEqual({ ok: false });
  });

  it('rejects an oversized rank limit', () => {
    const r = parseIntentResponse('{"intent":"rank","metric":"changePercent","direction":"up","limit":5000}');
    expect(r).toEqual({ ok: false });
  });

  it('rejects invalid JSON', () => {
    expect(parseIntentResponse('not json')).toEqual({ ok: false });
  });
  it('treats null fields as missing', () => {
    const r = parseIntentResponse('{"intent":"rank","metric":"changePercent","direction":null,"limit":10}');
    expect(r).toEqual({ ok: true, intent: { intent: 'rank', metric: 'changePercent', limit: 10 } });
  });
  it('accepts a rank with no direction (biggest movers either way)', () => {
    const r = parseIntentResponse('{"intent":"rank","metric":"changePercent","limit":10}');
    expect(r).toEqual({ ok: true, intent: { intent: 'rank', metric: 'changePercent', limit: 10 } });
  });
});