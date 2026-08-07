import { Landing } from "./components/Landing";

function App() {
  return (
    <Landing onQuerySelect={(query) => console.log('clicked:', query)} />
  )
}

export default App;