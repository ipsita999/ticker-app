import { isPositive } from '../lib/format';

// A % change with its direction: arrow for sighted users,
// "up"/"down" text for screen readers, color as a third cue.
export function Change({ value }: { value: number }) {
  const up = isPositive(value);
  return (
    <span className={up ? 'change change-up' : 'change change-down'}>
      <span aria-hidden="true">{up ? '↑' : '↓'}</span>
      <span className="sr-only">{up ? 'up' : 'down'}</span>
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}