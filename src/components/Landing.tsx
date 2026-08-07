import { EXAMPLE_QUERIES } from "../lib/exampleQueries";
import { QuoteCard } from "./QuoteCard";

interface LandingProps {
    onQuerySelect: (query: string) => void;
}

const WATCHLIST = [
    { symbol: 'AAPL', name: 'Apple Inc' },
    { symbol: 'NVDA', name: 'NVIDIA Corp' },
    { symbol: 'MSFT', name: 'Microsoft' },
    { symbol: 'SBUX', name: 'Starbucks' },
    { symbol: 'LLY', name: 'Eli Lilly' },
    { symbol: 'INTC', name: 'Intel Corp' },
]

export function Landing({ onQuerySelect }: LandingProps) {
    return(
        <main>
            <h1>Ask the market a question</h1>
            <p>In plain English. No filters to learn</p>

            <ul className = "examples">
                {EXAMPLE_QUERIES.map((query) => (
                    <li key={query}>
                        <button type="button" onClick={() => onQuerySelect(query)}>
                            {query}
                        </button>
                    </li>
                ))}
                </ul>

                <h2>Biggest movers today</h2>
                <div className="movers-grid">
                    {WATCHLIST.map((stock) => (
                      <QuoteCard key={stock.symbol} symbol={stock.symbol} name={stock.name} />  
                    ))}
                </div>
        </main>
    )
}