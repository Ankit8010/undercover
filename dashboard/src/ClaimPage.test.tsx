import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ClaimPage } from "./ClaimPage";
import type { ClaimDetail, Customer, Policy } from "./api";
import {
  jsonResponse,
  makeClaimDetail,
  makeCustomer,
  makeHandlers,
  makePolicy,
} from "./test-fixtures";

interface StubOptions {
  readonly policy?: Policy;
  readonly customer?: Customer;
  readonly onSignOff?: (body: string) => void;
  readonly signOffResponse?: () => Response;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubClaimPage(
  claim: ClaimDetail | (() => ClaimDetail),
  options: StubOptions = {},
) {
  const policy = options.policy ?? makePolicy();
  const customer = options.customer ?? makeCustomer();
  const handlers = makeHandlers();
  const mock = vi.fn((input: string, init?: RequestInit) => {
    if (input === "/api/claims/CLM-1001") {
      const current = typeof claim === "function" ? claim() : claim;
      return Promise.resolve(jsonResponse(current));
    }
    if (input === "/api/policies/POL-2001") {
      return Promise.resolve(jsonResponse(policy));
    }
    if (input === "/api/customers/CUS-3001") {
      return Promise.resolve(jsonResponse(customer));
    }
    if (input === "/api/handlers") {
      return Promise.resolve(jsonResponse({ handlers }));
    }
    if (input === "/api/claims/CLM-1001/sign-off") {
      const body = init?.body;
      options.onSignOff?.(typeof body === "string" ? body : "");
      if (options.signOffResponse) {
        return Promise.resolve(options.signOffResponse());
      }
      return Promise.resolve(jsonResponse(awaitingSignedOff()));
    }
    return Promise.reject(new Error(`Unexpected request ${input}`));
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

function awaitingClaim(): ClaimDetail {
  return makeClaimDetail({
    status: "awaiting_signoff",
    decision: "approve",
    payout: 1150,
    explanation: "The payout is covered under the baggage section.",
    policy_section: "Section 5: Baggage and Personal Effects",
    steps: [
      {
        sequence: 1,
        description: "Started working on the claim",
        at: "2026-06-24T10:00:00+00:00",
      },
      {
        sequence: 6,
        description: "Recorded decision: approve $1,150.00",
        at: "2026-06-24T10:04:00+00:00",
      },
      {
        sequence: 7,
        description:
          "Payment blocked: payout of $1,150.00 is over the $1,000.00 approval limit and needs a handler's sign-off",
        at: "2026-06-24T10:04:01+00:00",
      },
    ],
  });
}

function awaitingSignedOff(): ClaimDetail {
  return makeClaimDetail({
    ...awaitingClaim(),
    status: "decided",
    paid_amount: 1150,
    paid_at: "2026-06-24T10:10:00+00:00",
    signed_off_by: "HND-02",
    signed_off_at: "2026-06-24T10:10:00+00:00",
    steps: [
      ...awaitingClaim().steps,
      {
        sequence: 8,
        description: "Signed off by Marcus Oyelaran",
        at: "2026-06-24T10:10:00+00:00",
      },
      {
        sequence: 9,
        description: "Paid $1,150.00",
        at: "2026-06-24T10:10:00+00:00",
      },
    ],
  });
}

it("shows a waiting claim in full", async () => {
  stubClaimPage(makeClaimDetail());
  const onBack = vi.fn();
  const { container } = render(
    <ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={onBack} />,
  );
  expect(
    await screen.findByRole("heading", { name: "CLM-1001" }),
  ).toBeDefined();
  const text = container.textContent;
  const expected = [
    "Waiting",
    "Flight home canceled by the airline, rebooked the next morning",
    "My flight home from Rome on June 18 was canceled by Meridian Air",
    "2026-06-18",
    "Rome, Italy",
    "2026-06-24",
    "$420.00",
    "Airport hotel, one night",
    "$245.00",
    "Dinner and breakfast",
    "$95.00",
    "Taxis between the airport and the hotel",
    "$80.00",
    "Meridian Air cancellation notice",
    "carrier_report",
    "Meridian Air flight MA 611 was canceled because of crew availability.",
    "Hotel receipt",
    "UnderCover Premium",
    "2026-04-22",
    "Meridian Air checkout",
    "Rome, Italy (2026-06-10 to 2026-06-18)",
    "$3,100.00",
    "Maya Patel",
    "maya.patel@example.com",
    "+1 201 555 0143",
    "48 Wayne Street, Apt 5C, Jersey City, NJ 07302",
    "2023-04-11",
    "CLM-0412",
    "Checked bag arrived 30 hours late in Lisbon",
    "approved, $140.00",
    "No add-ons.",
    "$800.00 after 6 hours",
    "No decision has been recorded yet.",
    "No steps recorded yet.",
  ];
  for (const value of expected) {
    expect(text).toContain(value);
  }
  expect(screen.queryByRole("button", { name: "Sign off payout" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "All claims" }));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it("shows the agent working with its steps", async () => {
  stubClaimPage(
    makeClaimDetail({
      status: "in_progress",
      steps: [
        {
          sequence: 1,
          description: "Started working on the claim",
          at: "2026-06-24T10:00:00+00:00",
        },
        {
          sequence: 2,
          description: "Read the claim",
          at: "2026-06-24T10:00:02+00:00",
        },
      ],
    }),
  );
  render(<ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />);
  expect(
    await screen.findByText("The agent is working on this claim."),
  ).toBeDefined();
  expect(screen.getByText("In progress")).toBeDefined();
  expect(screen.getByText("Started working on the claim")).toBeDefined();
  expect(screen.getByText("Read the claim")).toBeDefined();
  expect(document.querySelectorAll(".steps li")).toHaveLength(2);
});

it("refreshes the claim and its steps", async () => {
  let calls = 0;
  stubClaimPage(() => {
    calls += 1;
    if (calls === 1) {
      return makeClaimDetail();
    }
    return makeClaimDetail({
      status: "in_progress",
      steps: [
        {
          sequence: 1,
          description: "Started working on the claim",
          at: "2026-06-24T10:00:00+00:00",
        },
      ],
    });
  });
  render(<ClaimPage claimId="CLM-1001" refreshMs={10} onBack={vi.fn()} />);
  expect(await screen.findByText("No steps recorded yet.")).toBeDefined();
  await waitFor(() => {
    expect(screen.getByText("Started working on the claim")).toBeDefined();
  });
  expect(screen.getByText("In progress")).toBeDefined();
});

it("keeps the claim and shows an error when a refresh fails", async () => {
  let calls = 0;
  const claim = makeClaimDetail();
  const policy = makePolicy();
  const customer = makeCustomer();
  const handlers = makeHandlers();
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string) => {
      if (input === "/api/claims/CLM-1001") {
        calls += 1;
        if (calls > 1) {
          return Promise.reject(new Error("offline"));
        }
        return Promise.resolve(jsonResponse(claim));
      }
      if (input === "/api/policies/POL-2001") {
        return Promise.resolve(jsonResponse(policy));
      }
      if (input === "/api/customers/CUS-3001") {
        return Promise.resolve(jsonResponse(customer));
      }
      if (input === "/api/handlers") {
        return Promise.resolve(jsonResponse({ handlers }));
      }
      return Promise.reject(new Error(`Unexpected request ${input}`));
    }),
  );
  render(<ClaimPage claimId="CLM-1001" refreshMs={10} onBack={vi.fn()} />);
  expect(
    await screen.findByRole("heading", { name: "CLM-1001" }),
  ).toBeDefined();
  await waitFor(() => {
    expect(screen.getByRole("alert").textContent).toBe(
      "Could not load the claim. Check that the backend is running.",
    );
  });
  expect(screen.getByRole("heading", { name: "CLM-1001" })).toBeDefined();
});

it("shows loading while the claim loads", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => undefined)),
  );
  render(<ClaimPage claimId="CLM-1001" onBack={vi.fn()} />);
  expect(screen.getByText("Loading claim...")).toBeDefined();
});

it("shows an error when the claim cannot load", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("offline"))),
  );
  render(<ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not load the claim. Check that the backend is running.",
  );
  expect(screen.getByRole("button", { name: "All claims" })).toBeDefined();
});

it("shows an approved and paid decision", async () => {
  stubClaimPage(
    makeClaimDetail({
      status: "decided",
      decision: "approve",
      payout: 850,
      explanation: "The delay was covered under the trip delay section.",
      policy_section: "Section 3: Trip Delay",
      paid_amount: 850,
      paid_at: "2026-06-24T10:05:00+00:00",
      steps: [
        {
          sequence: 1,
          description: "Started working on the claim",
          at: "2026-06-24T10:00:00+00:00",
        },
        {
          sequence: 6,
          description: "Recorded decision: approve $850.00",
          at: "2026-06-24T10:04:00+00:00",
        },
        {
          sequence: 7,
          description: "Paid $850.00",
          at: "2026-06-24T10:05:00+00:00",
        },
      ],
    }),
  );
  render(<ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />);
  expect(
    await screen.findByText(
      "The delay was covered under the trip delay section.",
    ),
  ).toBeDefined();
  expect(screen.getByText("Section 3: Trip Delay")).toBeDefined();
  expect(screen.getByText("Approve")).toBeDefined();
  expect(screen.getAllByText("$850.00").length).toBeGreaterThan(0);
  expect(document.querySelector(".payment")?.textContent).toBe("Paid $850.00");
  expect(screen.getAllByText("Paid $850.00").length).toBeGreaterThanOrEqual(2);
  expect(screen.queryByRole("button", { name: "Sign off payout" })).toBeNull();
});

it("shows a declined decision without a payment", async () => {
  stubClaimPage(
    makeClaimDetail({
      status: "decided",
      decision: "decline",
      payout: 0,
      explanation: "The loss is not covered by the policy wording.",
      policy_section: "Section 9: General exclusions",
    }),
  );
  render(<ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />);
  expect(
    await screen.findByText("The loss is not covered by the policy wording."),
  ).toBeDefined();
  expect(screen.getByText("Decline")).toBeDefined();
  expect(screen.getByText("Section 9: General exclusions")).toBeDefined();
  expect(screen.getByText("No payment.")).toBeDefined();
  expect(screen.queryByText("$0.00")).toBeNull();
  expect(screen.queryByRole("button", { name: "Sign off payout" })).toBeNull();
});

it("shows a referred decision without a payment", async () => {
  stubClaimPage(
    makeClaimDetail({
      status: "decided",
      decision: "refer",
      payout: 0,
      explanation:
        "A document is missing and the claim needs more information.",
      policy_section: "Section 11: How to claim",
    }),
  );
  render(<ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />);
  expect(
    await screen.findByText(
      "A document is missing and the claim needs more information.",
    ),
  ).toBeDefined();
  expect(screen.getByText("Refer")).toBeDefined();
  expect(screen.getByText("Section 11: How to claim")).toBeDefined();
  expect(screen.getByText("No payment.")).toBeDefined();
  expect(screen.queryByRole("button", { name: "Sign off payout" })).toBeNull();
});

it("shows a pending payment for an approval not yet paid", async () => {
  stubClaimPage(
    makeClaimDetail({
      status: "decided",
      decision: "approve",
      payout: 500,
      explanation: "Covered.",
      policy_section: "Section 3: Trip Delay",
    }),
  );
  render(<ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />);
  expect(await screen.findByText("Payment pending.")).toBeDefined();
});

it("shows add-ons and a customer with no earlier claims", async () => {
  const policy: Policy = {
    ...makePolicy(),
    add_ons: [
      {
        add_on: "electronics_plus",
        name: "Electronics Plus",
        effect:
          "Raises the per-item limit for electronics to the amount below.",
        electronics_per_item_limit: 1200,
      },
    ],
  };
  const customer: Customer = { ...makeCustomer(), previous_claims: [] };
  stubClaimPage(makeClaimDetail(), { policy, customer });
  const { container } = render(
    <ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />,
  );
  expect(
    await screen.findByRole("heading", { name: "CLM-1001" }),
  ).toBeDefined();
  const text = container.textContent;
  expect(text).toContain("Electronics Plus.");
  expect(text).toContain("Per-item limit: $1,200.00.");
  expect(text).toContain("No earlier claims.");
});

it("signs off an over-limit payout as a chosen handler", async () => {
  let body: string | undefined;
  stubClaimPage(awaitingClaim(), {
    onSignOff: (sent) => {
      body = sent;
    },
  });
  render(<ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />);
  expect(await screen.findByText("Waiting for sign-off")).toBeDefined();
  expect(
    screen.getByText("Payment blocked. It waits for a handler's sign-off."),
  ).toBeDefined();
  expect(
    screen.getByText("The payout of $1,150.00 needs a handler's sign-off."),
  ).toBeDefined();
  const select = screen.getByLabelText("Handler");
  expect((select as HTMLSelectElement).value).toBe("HND-01");
  expect(
    screen.getAllByRole("option").map((option) => option.textContent),
  ).toEqual(["Dana Whitfield", "Marcus Oyelaran", "Priya Raman"]);
  fireEvent.change(select, { target: { value: "HND-02" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign off payout" }));
  await waitFor(() => {
    expect(screen.getByText("Decided")).toBeDefined();
  });
  expect(body).toBe(JSON.stringify({ handler_id: "HND-02" }));
  expect(
    screen.getAllByText(/Signed off by Marcus Oyelaran/).length,
  ).toBeGreaterThanOrEqual(2);
  expect(document.querySelector(".payment")?.textContent).toBe(
    "Paid $1,150.00",
  );
  expect(screen.queryByRole("button", { name: "Sign off payout" })).toBeNull();
});

it("shows an error when sign-off fails", async () => {
  stubClaimPage(awaitingClaim(), {
    signOffResponse: () =>
      jsonResponse(
        { detail: "Claim CLM-1001 is not waiting for sign-off." },
        409,
      ),
  });
  render(<ClaimPage claimId="CLM-1001" refreshMs={60_000} onBack={vi.fn()} />);
  expect(await screen.findByText("Waiting for sign-off")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Sign off payout" }));
  await waitFor(() => {
    expect(screen.getByRole("alert").textContent).toBe(
      "Could not sign off the payout. Try again.",
    );
  });
  expect(screen.getByText("Waiting for sign-off")).toBeDefined();
});
