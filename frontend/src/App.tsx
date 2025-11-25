import { Header } from "./components/Header";
import { RedEnvelopePage } from "./components/RedEnvelopePage";

function App() {

  return (
    <>
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          background:
            "radial-gradient(circle at top, #1f2933 0%, #0f172a 55%, #020617 100%)",
          color: "#e2e8f0",
        }}
      >
        <Header />
        <RedEnvelopePage />
      </div>
    </>
  )
}

export default App
