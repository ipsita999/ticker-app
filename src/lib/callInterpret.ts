import { parseFilterResponse, type InterpretResult } from './interpretQuery';

export async function callInterpret(query: string): Promise<InterpretResult> {
  try {
    const res = await fetch('/api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });

    if (!res.ok) return { ok: false };

    const data = await res.json();
    return parseFilterResponse(data.raw);
  } catch {
    return { ok: false };
  }
}