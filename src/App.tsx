import { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { SymbolTable } from './components/SymbolTable';
import type { AskRequest } from './types';

function App() {
  // A question clicked in the sidebar. The id makes clicking the same
  // question twice count as a new request.
  const [asked, setAsked] = useState<AskRequest | null>(null);

  return (
    <div className="layout">
      <Sidebar onAsk={(text) => setAsked({ text, id: Date.now() })} />
      <SymbolTable asked={asked} />
    </div>
  );
}

export default App;