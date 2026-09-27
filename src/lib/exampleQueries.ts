// Example questions shown in the sidebar on desktop. Each one has been checked
// against the router with curl; keep it that way when adding more.
export const EXAMPLE_QUERIES = [
  'Tech stocks that are down',
  'Top 5 healthcare stocks',
  'Are banks having a rough day?',
  "What's a P/E ratio?",
  "What's the difference between a stock and an ETF?",
  'Tell me about Nike',
] as const;

// A shorter set for the phone chip grid, where only four fit comfortably.
// The label is shortened to fit two per row; the query sent is the full sentence.
export const EXAMPLE_CHIPS = [
  { label: 'Tech stocks down', query: 'Tech stocks that are down' },
  { label: 'How are banks?', query: 'Are banks having a rough day?' },
  { label: "What's a P/E ratio?", query: "What's a P/E ratio?" },
  { label: 'Stock vs ETF?', query: "What's the difference between a stock and an ETF?" },
] as const;