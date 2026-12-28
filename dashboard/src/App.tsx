import { useState } from "react";
import { InstructionsPage } from "./InstructionsPage";
import { QueuePage } from "./QueuePage";

type View = "claims" | "instructions";

export function App() {
  const [view, setView] = useState<View>("claims");

  return (
    <div className="app">
      <header className="site-header">
        <div>
          <h1>UnderCover</h1>
          <p className="tagline">
            Claims handled straight through, with handlers in control.
          </p>
        </div>
        <nav aria-label="Main navigation" className="main-nav">
          <button
            type="button"
            className={
              view === "claims" ? "nav-link nav-link-active" : "nav-link"
            }
            aria-current={view === "claims" ? "page" : undefined}
            onClick={() => {
              setView("claims");
            }}
          >
            Claims
          </button>
          <button
            type="button"
            className={
              view === "instructions" ? "nav-link nav-link-active" : "nav-link"
            }
            aria-current={view === "instructions" ? "page" : undefined}
            onClick={() => {
              setView("instructions");
            }}
          >
            Agent instructions
          </button>
        </nav>
      </header>
      <main>{view === "claims" ? <QueuePage /> : <InstructionsPage />}</main>
    </div>
  );
}
