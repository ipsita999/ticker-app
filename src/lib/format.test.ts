import { describe, it, expect } from 'vitest';
import { formatPercent, isPositive } from './format';

describe('formatPercent', () => {
  it('adds a plus sign to gains', () => {
    expect(formatPercent(2.5)).toBe('+2.50%');
  });

  it('keeps the minus sign on losses', () => {
    expect(formatPercent(-2.5)).toBe('-2.50%');
  });

  it('treats zero as positive', () => {
    expect(formatPercent(0)).toBe('+0.00%');
  });
});

describe('isPositive', () => {
  it('is true for positive numbers', () => {
    expect(isPositive(5)).toBe(true);
  });

  it('is false for negative numbers', () => {
    expect(isPositive(-5)).toBe(false);
  });
});