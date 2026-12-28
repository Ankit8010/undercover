import { useEffect, useState } from "react";
import { fetchClaims, type ClaimSummary } from "./api";
import { DECISION_LABELS, formatMoney, STATUS_LABELS } from "./format";

interface QueuePageProps {
  readonly refreshMs?: number;
  readonly onOpenClaim?: (claimId: string) => void;
}

function decisionText(claim: ClaimSummary): string {
  if (claim.decision === null) {
    return "—";
  }
  const label = DECISION_LABELS[claim.decision];
  if (claim.decision === "approve" && claim.payout !== null) {
    return `${label} ${formatMoney(claim.payout)}`;
  }
  return label;
}

export function QueuePage({ refreshMs = 2000, onOpenClaim }: QueuePageProps) {
  const [claims, setClaims] = useState<ClaimSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      void fetchClaims()
        .then((data) => {
          if (!active) return;
          setClaims(data);
          setError(null);
        })
        .catch(() => {
          if (!active) return;
          setError(
            "Could not load the claims. Check that the backend is running.",
          );
        });
    };
    load();
    const timer = window.setInterval(load, refreshMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [refreshMs]);

  if (claims === null && error !== null) {
    return (
      <p className="notice notice-error" role="alert">
        {error}
      </p>
    );
  }
  if (claims === null) {
    return <p className="notice">Loading claims...</p>;
  }

  return (
    <section>
      <div className="page-heading">
        <h2>Claims queue</h2>
        <p className="muted">{claims.length} claims in the queue</p>
      </div>
      {error !== null ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="panel table-panel">
        <table className="claims-table">
          <thead>
            <tr>
              <th scope="col">Claim</th>
              <th scope="col">Customer</th>
              <th scope="col">Summary</th>
              <th scope="col">Claimed</th>
              <th scope="col">Status</th>
              <th scope="col">Decision</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((claim) => (
              <tr key={claim.claim_id}>
                <td>
                  {onOpenClaim === undefined ? (
                    <span className="mono">{claim.claim_id}</span>
                  ) : (
                    <button
                      type="button"
                      className="claim-link mono"
                      onClick={() => {
                        onOpenClaim(claim.claim_id);
                      }}
                    >
                      {claim.claim_id}
                    </button>
                  )}
                </td>
                <td>{claim.customer_name}</td>
                <td>{claim.summary}</td>
                <td className="mono amount">
                  {formatMoney(claim.amount_claimed)}
                </td>
                <td>
                  <span className={`badge badge-${claim.status}`}>
                    {STATUS_LABELS[claim.status]}
                  </span>
                </td>
                <td>{decisionText(claim)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
