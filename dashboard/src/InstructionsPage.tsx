import { useEffect, useState, type ReactNode } from "react";
import { fetchInstructions } from "./api";

export function InstructionsPage() {
  const [instructions, setInstructions] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchInstructions()
      .then((text) => {
        if (active) setInstructions(text);
      })
      .catch(() => {
        if (active) setError("Could not load the instructions.");
      });
    return () => {
      active = false;
    };
  }, []);

  let content: ReactNode;
  if (error !== null) {
    content = (
      <p className="notice notice-error" role="alert">
        {error}
      </p>
    );
  } else if (instructions === null) {
    content = <p className="notice">Loading instructions...</p>;
  } else {
    content = (
      <article className="panel instructions">
        <pre>{instructions}</pre>
      </article>
    );
  }

  return (
    <section>
      <div className="page-heading">
        <h2>Agent instructions</h2>
        <p className="muted">
          Read only. The UnderCover Agent uses these instructions on every
          claim.
        </p>
      </div>
      {content}
    </section>
  );
}
