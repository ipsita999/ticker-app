import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuoteCard } from './QuoteCard';

// Replace the real useQuote hook with a fake we control
vi.mock('../hooks/useQuote', () => ({
  useQuote: () => ({
    status: 'success',
    data: { symbol: 'AAPL', price: 228.4, change: 2.1, changePercent: 0.93 },
  }),
}));

describe('QuoteCard', () => {
  it('shows the symbol and formatted price', () => {
    render(<QuoteCard symbol="AAPL" name="Apple Inc" />);

    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('Apple Inc')).toBeInTheDocument();
    expect(screen.getByText('$228.40')).toBeInTheDocument();
  });

  it('shows a positive change with the up indicator', () => {
    render(<QuoteCard symbol="AAPL" name="Apple Inc" />);
    expect(screen.getByText(/\+0\.93%/)).toBeInTheDocument();
  });
});