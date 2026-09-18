import { Sidebar } from "./components/Sidebar";
import { SymbolTable } from "./components/SymbolTable";

function App() {
  return (
    <div className="layout">
      <Sidebar />
      <SymbolTable />
    </div>
  );
}

export default App;