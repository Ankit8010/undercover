import { useEffect, useState, type ReactNode } from "react";
import {
  fetchClaim,
  fetchCustomer,
  fetchHandlers,
  fetchPolicy,
  signOffClaim,
  type ClaimDetail,
  type ClaimStep,
  type Customer,
  type Decision,
  type Handler,
  type Policy,
} from "./api";
import {
  claimTypeLabel,
  DECISION_LABELS,
  formatMoney,
  formatTime,
  STATUS_LABELS,
} from "./format";

interface ClaimPageProps {
  readonly claimId: string;
  readonly refreshMs?: number;
  readonly onBack: () => void;
}

interface ClaimData {
  readonly claim: ClaimDetail;
  readonly policy: Policy;
  readonly customer: Customer;
  readonly handlers: Handler[];
}

interface FactProps {
  readonly label: string;
  readonly value: string;
}

function Fact({ label, value }: FactProps) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function ClaimSection({ claim }: { readonly claim: ClaimDetail }) {
  return (
    <article className="panel">
      <h3>Claim</h3>
      <dl className="facts">
        <Fact label="Type" value={claimTypeLabel(claim.claim_type)} />
        <Fact label="Incident date" value={claim.incident_date} />
        <Fact label="Location" value={claim.incident_location} />
        <Fact label="Submitted" value={claim.submitted_on} />
        <Fact
          label="Amount claimed"
          value={formatMoney(claim.amount_claimed)}
        />
      </dl>
      <h4>Story</h4>
      <p className="story">{claim.story}</p>
      <h4>Items claimed</h4>
      <table className="items-table">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Category</th>
            <th scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {claim.items.map((item) => (
            <tr key={item.description}>
              <td>{item.description}</td>
              <td>{item.category}</td>
              <td className="mono amount">{formatMoney(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h4>Documents</h4>
      <div className="documents">
        {claim.documents.map((document) => (
          <div key={document.name} className="document">
            <p className="document-name">
              {document.name}{" "}
              <span className="mono muted">{document.type}</span>
            </p>
            <p>{document.content}</p>
          </div>
        ))}
      </div>
    </article>
  );
}

function PolicySection({ policy }: { readonly policy: Policy }) {
  const plan = policy.plan_details;
  return (
    <article className="panel">
      <h3>Policy</h3>
      <dl className="facts">
        <Fact label="Policy" value={policy.policy_id} />
        <Fact label="Plan" value={plan.name} />
        <Fact label="Purchased" value={policy.purchased_on} />
        <Fact label="Sold through" value={policy.sold_through} />
        <Fact
          label="Trip"
          value={`${policy.trip.destination} (${policy.trip.departs_on} to ${policy.trip.returns_on})`}
        />
        <Fact label="Trip cost" value={formatMoney(policy.trip.trip_cost)} />
        <Fact label="Travelers" value={policy.travelers.join(", ")} />
      </dl>
      <h4>Plan limits</h4>
      <dl className="facts">
        <Fact
          label="Trip cancellation maximum"
          value={formatMoney(plan.trip_cancellation_max)}
        />
        <Fact
          label="Trip delay"
          value={`${formatMoney(plan.trip_delay_max)} after ${String(plan.trip_delay_waiting_hours)} hours`}
        />
        <Fact
          label="Baggage delay"
          value={`${formatMoney(plan.baggage_delay_max)} after ${String(plan.baggage_delay_waiting_hours)} hours`}
        />
        <Fact
          label="Baggage and personal effects maximum"
          value={formatMoney(plan.baggage_max)}
        />
        <Fact label="Per-item limit" value={formatMoney(plan.per_item_limit)} />
        <Fact label="Passport maximum" value={formatMoney(plan.passport_max)} />
        <Fact
          label="Emergency medical maximum"
          value={formatMoney(plan.emergency_medical_max)}
        />
        <Fact label="Deductible" value={formatMoney(plan.deductible)} />
      </dl>
      <h4>Add-ons</h4>
      {policy.add_ons.length === 0 ? (
        <p className="muted">No add-ons.</p>
      ) : (
        <ul className="add-ons">
          {policy.add_ons.map((addOn) => (
            <li key={addOn.add_on}>
              <strong>{addOn.name}.</strong> {addOn.effect}
              {addOn.electronics_per_item_limit === undefined
                ? null
                : ` Per-item limit: ${formatMoney(addOn.electronics_per_item_limit)}.`}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function CustomerSection({ customer }: { readonly customer: Customer }) {
  return (
    <article className="panel">
      <h3>Customer</h3>
      <dl className="facts">
        <Fact label="Name" value={customer.name} />
        <Fact label="Email" value={customer.email} />
        <Fact label="Phone" value={customer.phone} />
        <Fact
          label="Address"
          value={`${customer.address.street}, ${customer.address.city}, ${customer.address.state} ${customer.address.zip}`}
        />
        <Fact label="Customer since" value={customer.customer_since} />
      </dl>
      <h4>Claim history</h4>
      {customer.previous_claims.length === 0 ? (
        <p className="muted">No earlier claims.</p>
      ) : (
        <ul className="history">
          {customer.previous_claims.map((previous) => (
            <li key={previous.claim_id}>
              <p>
                <span className="mono">{previous.claim_id}</span>{" "}
                {previous.summary} ({previous.incident_date});{" "}
                {previous.outcome}, {formatMoney(previous.amount_paid)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function paymentStatus(claim: ClaimDetail): ReactNode {
  if (claim.paid_amount !== null) {
    return <p className="payment">Paid {formatMoney(claim.paid_amount)}</p>;
  }
  if (claim.status === "awaiting_signoff") {
    return (
      <p className="payment-pending">
        Payment blocked. It waits for a handler's sign-off.
      </p>
    );
  }
  if (claim.decision === "approve") {
    return <p className="muted">Payment pending.</p>;
  }
  return <p className="muted">No payment.</p>;
}

interface DecisionPanelProps {
  readonly claim: ClaimDetail;
  readonly handlers: Handler[];
  readonly onUpdated: (claim: ClaimDetail) => void;
}

function signedOffByName(
  claim: ClaimDetail,
  handlers: Handler[],
): string | null {
  if (claim.signed_off_by === null) {
    return null;
  }
  const handler = handlers.find(
    (item) => item.handler_id === claim.signed_off_by,
  );
  return handler?.name ?? claim.signed_off_by;
}

interface DecisionDetailsProps {
  readonly claim: ClaimDetail;
  readonly decision: Decision;
  readonly handlers: Handler[];
}

function DecisionDetails({ claim, decision, handlers }: DecisionDetailsProps) {
  const signedOffBy = signedOffByName(claim, handlers);
  const payout =
    decision === "approve" && claim.payout !== null ? claim.payout : null;
  return (
    <>
      <dl className="facts">
        <Fact label="Decision" value={DECISION_LABELS[decision]} />
        {payout === null ? null : (
          <Fact label="Payout" value={formatMoney(payout)} />
        )}
        {claim.policy_section === null ? null : (
          <Fact label="Relevant policy section" value={claim.policy_section} />
        )}
      </dl>
      {claim.explanation === null ? null : (
        <>
          <h4>Explanation</h4>
          <p className="explanation">{claim.explanation}</p>
        </>
      )}
      {paymentStatus(claim)}
      {signedOffBy === null ? null : (
        <p className="signed-off">
          Signed off by {signedOffBy}
          {claim.signed_off_at === null
            ? "."
            : ` at ${formatTime(claim.signed_off_at)}.`}
        </p>
      )}
    </>
  );
}

interface SignOffFormProps {
  readonly claim: ClaimDetail;
  readonly payout: number;
  readonly handlers: Handler[];
  readonly onUpdated: (claim: ClaimDetail) => void;
}

function SignOffForm({ claim, payout, handlers, onUpdated }: SignOffFormProps) {
  const [handlerId, setHandlerId] = useState("");
  const [signingOff, setSigningOff] = useState(false);
  const [signOffError, setSignOffError] = useState<string | null>(null);
  const selectedHandler = handlerId || handlers[0]?.handler_id || "";

  const handleSignOff = () => {
    setSigningOff(true);
    setSignOffError(null);
    void signOffClaim(claim.claim_id, selectedHandler)
      .then((updated) => {
        onUpdated(updated);
        setSigningOff(false);
      })
      .catch(() => {
        setSignOffError("Could not sign off the payout. Try again.");
        setSigningOff(false);
      });
  };

  return (
    <div className="sign-off">
      <h4>Handler sign-off</h4>
      <p>The payout of {formatMoney(payout)} needs a handler's sign-off.</p>
      <div className="sign-off-form">
        <label htmlFor="sign-off-handler">Handler</label>
        <select
          id="sign-off-handler"
          value={selectedHandler}
          onChange={(event) => {
            setHandlerId(event.target.value);
          }}
        >
          {handlers.map((handler) => (
            <option key={handler.handler_id} value={handler.handler_id}>
              {handler.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="primary-button"
          disabled={signingOff || selectedHandler === ""}
          onClick={handleSignOff}
        >
          Sign off payout
        </button>
      </div>
      {signOffError === null ? null : (
        <p className="notice notice-error" role="alert">
          {signOffError}
        </p>
      )}
    </div>
  );
}

function DecisionPanel({ claim, handlers, onUpdated }: DecisionPanelProps) {
  let content: ReactNode;
  if (claim.decision === null) {
    const message =
      claim.status === "in_progress"
        ? "The agent is working on this claim."
        : "No decision has been recorded yet.";
    content = <p className="muted">{message}</p>;
  } else {
    content = (
      <>
        <DecisionDetails
          claim={claim}
          decision={claim.decision}
          handlers={handlers}
        />
        {claim.status === "awaiting_signoff" && claim.payout !== null ? (
          <SignOffForm
            claim={claim}
            payout={claim.payout}
            handlers={handlers}
            onUpdated={onUpdated}
          />
        ) : null}
      </>
    );
  }

  return (
    <article className="panel">
      <h3>Decision</h3>
      {content}
    </article>
  );
}

function StepsPanel({ steps }: { readonly steps: ClaimStep[] }) {
  return (
    <article className="panel">
      <h3>Agent steps</h3>
      {steps.length === 0 ? (
        <p className="muted">No steps recorded yet.</p>
      ) : (
        <ol className="steps">
          {steps.map((step) => (
            <li key={step.sequence}>
              <span className="step-time mono">{formatTime(step.at)}</span>
              <span className="step-text">{step.description}</span>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export function ClaimPage({
  claimId,
  refreshMs = 1000,
  onBack,
}: ClaimPageProps) {
  const [data, setData] = useState<ClaimData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const claim = await fetchClaim(claimId);
        const [policy, customer, handlers] = await Promise.all([
          fetchPolicy(claim.policy_id),
          fetchCustomer(claim.customer_id),
          fetchHandlers(),
        ]);
        if (!active) return;
        setData({ claim, policy, customer, handlers });
        setError(null);
      } catch {
        if (active) {
          setError(
            "Could not load the claim. Check that the backend is running.",
          );
        }
      }
    };
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, refreshMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [claimId, refreshMs]);

  if (data === null && error !== null) {
    return (
      <section>
        <button type="button" className="back-link" onClick={onBack}>
          All claims
        </button>
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      </section>
    );
  }
  if (data === null) {
    return <p className="notice">Loading claim...</p>;
  }

  const { claim, policy, customer, handlers } = data;
  return (
    <section>
      <button type="button" className="back-link" onClick={onBack}>
        All claims
      </button>
      <div className="page-heading">
        <div>
          <h2>
            <span className="mono">{claim.claim_id}</span>
          </h2>
          <p className="muted">{claim.summary}</p>
        </div>
        <span className={`badge badge-${claim.status}`}>
          {STATUS_LABELS[claim.status]}
        </span>
      </div>
      {error === null ? null : (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      <div className="detail-grid">
        <div className="detail-main">
          <ClaimSection claim={claim} />
          <PolicySection policy={policy} />
          <CustomerSection customer={customer} />
        </div>
        <aside className="detail-side">
          <DecisionPanel
            claim={claim}
            handlers={handlers}
            onUpdated={(updated) => {
              setData((current) =>
                current === null ? current : { ...current, claim: updated },
              );
            }}
          />
          <StepsPanel steps={claim.steps} />
        </aside>
      </div>
    </section>
  );
}
