import { useState, type ReactNode } from "react";
import { ClaimPage } from "./ClaimPage";
import { InstructionsPage } from "./InstructionsPage";
import { QueuePage } from "./QueuePage";

type View =
  | { page: "claims" }
  | { page: "claim"; claimId: string }
  | { page: "instructions" };

export function App() {
  const [view, setView] = useState<View>({ page: "claims" });

  let content: ReactNode;
  if (view.page === "claims") {
    content = (
      <QueuePage
        onOpenClaim={(claimId) => {
          setView({ page: "claim", claimId });
        }}
      />
    );
  } else if (view.page === "claim") {
    content = (
      <ClaimPage
        claimId={view.claimId}
        onBack={() => {
          setView({ page: "claims" });
        }}
      />
    );
  } else {
    content = <InstructionsPage />;
  }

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
              view.page === "instructions"
                ? "nav-link"
                : "nav-link nav-link-active"
            }
            aria-current={view.page === "instructions" ? undefined : "page"}
            onClick={() => {
              setView({ page: "claims" });
            }}
          >
            Claims
          </button>
          <button
            type="button"
            className={
              view.page === "instructions"
                ? "nav-link nav-link-active"
                : "nav-link"
            }
            aria-current={view.page === "instructions" ? "page" : undefined}
            onClick={() => {
              setView({ page: "instructions" });
            }}
          >
            Agent instructions
          </button>
        </nav>
      </header>
      <main>{content}</main>
    </div>
  );
}
