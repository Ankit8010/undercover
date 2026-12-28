import type {
  ClaimDetail,
  ClaimSummary,
  Customer,
  Handler,
  Policy,
} from "./api";

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function makeClaims(): ClaimSummary[] {
  return [
    {
      claim_id: "CLM-1001",
      summary: "Flight home canceled by the airline, rebooked the next morning",
      claim_type: "trip_delay",
      customer_name: "Maya Patel",
      amount_claimed: 420,
      submitted_on: "2026-06-24",
      status: "waiting",
      decision: null,
      payout: null,
    },
    {
      claim_id: "CLM-1002",
      summary: "Suitcase lost on a connecting flight",
      claim_type: "baggage",
      customer_name: "Tom Becker",
      amount_claimed: 1150,
      submitted_on: "2026-07-20",
      status: "in_progress",
      decision: null,
      payout: null,
    },
    {
      claim_id: "CLM-1003",
      summary: "Emergency treatment in Lisbon",
      claim_type: "emergency_medical",
      customer_name: "Aiko Tanaka",
      amount_claimed: 2100,
      submitted_on: "2026-07-05",
      status: "awaiting_signoff",
      decision: "approve",
      payout: 1250,
    },
    {
      claim_id: "CLM-1004",
      summary: "Delayed flight to Edinburgh",
      claim_type: "trip_delay",
      customer_name: "Danielle Okafor",
      amount_claimed: 300,
      submitted_on: "2026-07-12",
      status: "decided",
      decision: "decline",
      payout: 0,
    },
  ];
}

export function makeClaimDetail(
  overrides: Partial<ClaimDetail> = {},
): ClaimDetail {
  return {
    claim_id: "CLM-1001",
    policy_id: "POL-2001",
    customer_id: "CUS-3001",
    claim_type: "trip_delay",
    submitted_on: "2026-06-24",
    incident_date: "2026-06-18",
    incident_location: "Rome, Italy",
    summary: "Flight home canceled by the airline, rebooked the next morning",
    story:
      "My flight home from Rome on June 18 was canceled by Meridian Air about two hours before departure because of a crew problem.",
    items: [
      {
        description: "Airport hotel, one night",
        category: "accommodation",
        amount: 245,
      },
      { description: "Dinner and breakfast", category: "meals", amount: 95 },
      {
        description: "Taxis between the airport and the hotel",
        category: "transport",
        amount: 80,
      },
    ],
    amount_claimed: 420,
    documents: [
      {
        name: "Meridian Air cancellation notice",
        type: "carrier_report",
        content:
          "Meridian Air flight MA 611 was canceled because of crew availability.",
      },
      {
        name: "Hotel receipt",
        type: "receipt",
        content: "Hotel Aurelia Fiumicino. One night. Total paid: $245.00.",
      },
    ],
    status: "waiting",
    decision: null,
    payout: null,
    explanation: null,
    policy_section: null,
    paid_amount: null,
    paid_at: null,
    signed_off_by: null,
    signed_off_at: null,
    steps: [],
    ...overrides,
  };
}

export function makePolicy(): Policy {
  return {
    policy_id: "POL-2001",
    customer_id: "CUS-3001",
    plan: "premium",
    plan_details: {
      plan: "premium",
      name: "UnderCover Premium",
      trip_cancellation_max: 5000,
      trip_delay_waiting_hours: 6,
      trip_delay_max: 800,
      baggage_delay_waiting_hours: 12,
      baggage_delay_max: 300,
      baggage_max: 1500,
      per_item_limit: 300,
      passport_max: 250,
      emergency_medical_max: 100000,
      deductible: 50,
    },
    add_ons: [],
    purchased_on: "2026-04-22",
    sold_through: "Meridian Air checkout",
    trip: {
      destination: "Rome, Italy",
      departs_on: "2026-06-10",
      returns_on: "2026-06-18",
      trip_cost: 3100,
    },
    travelers: ["Maya Patel"],
    status: "active",
  };
}

export function makeCustomer(): Customer {
  return {
    customer_id: "CUS-3001",
    name: "Maya Patel",
    email: "maya.patel@example.com",
    phone: "+1 201 555 0143",
    date_of_birth: "1988-03-14",
    address: {
      street: "48 Wayne Street, Apt 5C",
      city: "Jersey City",
      state: "NJ",
      zip: "07302",
    },
    customer_since: "2023-04-11",
    previous_claims: [
      {
        claim_id: "CLM-0412",
        filed_on: "2024-08-19",
        incident_date: "2024-08-09",
        claim_type: "baggage_delay",
        summary: "Checked bag arrived 30 hours late in Lisbon",
        outcome: "approved",
        amount_paid: 140,
      },
    ],
  };
}

export function makeHandlers(): Handler[] {
  return [
    {
      handler_id: "HND-01",
      name: "Dana Whitfield",
      role: "Senior Claims Handler",
      email: "dana.whitfield@undercover.example",
      can_approve_over_limit: true,
    },
    {
      handler_id: "HND-02",
      name: "Marcus Oyelaran",
      role: "Claims Handler",
      email: "marcus.oyelaran@undercover.example",
      can_approve_over_limit: true,
    },
    {
      handler_id: "HND-03",
      name: "Priya Raman",
      role: "Claims Handler",
      email: "priya.raman@undercover.example",
      can_approve_over_limit: true,
    },
  ];
}
