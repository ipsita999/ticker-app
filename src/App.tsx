import { QuoteCard } from "./components/QuoteCard";


const WATCHLIST = [
  {symbol: 'APPL', name: 'Apple Inc'},
  {symbol: 'MSFT', name: 'Microsoft'},
  {symbol:'NVDA', name: 'NVIDIA Corp'},
  {symbol: 'SBUX', name: 'Starbucks'},
  {symbol: 'INTC', name: 'Intel Corp'},
];


function App() {
  return (
    <main>
      <h1>Ticker</h1>
      <div className="grid">
        {WATCHLIST.map((stock) => (
          <QuoteCard
          key={stock.symbol}
          symbol={stock.symbol}
          name={stock.name}
          />

        ))}
      </div>
    </main>
  )
}

export default App;