export type ClaimStatus =
  "waiting" | "in_progress" | "awaiting_signoff" | "decided";

export type Decision = "approve" | "decline" | "refer";

export interface ClaimSummary {
  claim_id: string;
  summary: string;
  claim_type: string;
  customer_name: string;
  amount_claimed: number;
  submitted_on: string;
  status: ClaimStatus;
  decision: Decision | null;
  payout: number | null;
}

export interface ClaimItem {
  description: string;
  category: string;
  amount: number;
}

export interface ClaimDocument {
  name: string;
  type: string;
  content: string;
}

export interface ClaimStep {
  sequence: number;
  description: string;
  at: string;
}

export interface ClaimDetail {
  claim_id: string;
  policy_id: string;
  customer_id: string;
  claim_type: string;
  submitted_on: string;
  incident_date: string;
  incident_location: string;
  summary: string;
  story: string;
  items: ClaimItem[];
  amount_claimed: number;
  documents: ClaimDocument[];
  status: ClaimStatus;
  decision: Decision | null;
  payout: number | null;
  explanation: string | null;
  policy_section: string | null;
  paid_amount: number | null;
  paid_at: string | null;
  signed_off_by: string | null;
  signed_off_at: string | null;
  steps: ClaimStep[];
}

export interface PlanDetails {
  plan: string;
  name: string;
  trip_cancellation_max: number;
  trip_delay_waiting_hours: number;
  trip_delay_max: number;
  baggage_delay_waiting_hours: number;
  baggage_delay_max: number;
  baggage_max: number;
  per_item_limit: number;
  passport_max: number;
  emergency_medical_max: number;
  deductible: number;
}

export interface AddOn {
  add_on: string;
  name: string;
  effect: string;
  electronics_per_item_limit?: number;
}

export interface Trip {
  destination: string;
  departs_on: string;
  returns_on: string;
  trip_cost: number;
}

export interface Policy {
  policy_id: string;
  customer_id: string;
  plan: string;
  plan_details: PlanDetails;
  add_ons: AddOn[];
  purchased_on: string;
  sold_through: string;
  trip: Trip;
  travelers: string[];
  status: string;
}

export interface PreviousClaim {
  claim_id: string;
  filed_on: string;
  incident_date: string;
  claim_type: string;
  summary: string;
  outcome: string;
  amount_paid: number;
}

export interface Address {
  street: string;
  city: string;
  state: string;
  zip: string;
}

export interface Customer {
  customer_id: string;
  name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  address: Address;
  customer_since: string;
  previous_claims: PreviousClaim[];
}

export interface Handler {
  handler_id: string;
  name: string;
  role: string;
  email: string;
  can_approve_over_limit: boolean;
}

async function errorDetail(response: Response): Promise<string> {
  const body = (await response.json()) as { detail?: unknown };
  return typeof body.detail === "string"
    ? body.detail
    : `Request failed (${String(response.status)}).`;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(await errorDetail(response));
  }
  return (await response.json()) as T;
}

export async function fetchClaims(): Promise<ClaimSummary[]> {
  const data = await getJson<{ claims: ClaimSummary[] }>("/api/claims");
  return data.claims;
}

export async function fetchClaim(claimId: string): Promise<ClaimDetail> {
  return getJson<ClaimDetail>(`/api/claims/${encodeURIComponent(claimId)}`);
}

export async function fetchPolicy(policyId: string): Promise<Policy> {
  return getJson<Policy>(`/api/policies/${encodeURIComponent(policyId)}`);
}

export async function fetchCustomer(customerId: string): Promise<Customer> {
  return getJson<Customer>(`/api/customers/${encodeURIComponent(customerId)}`);
}

export async function fetchHandlers(): Promise<Handler[]> {
  const data = await getJson<{ handlers: Handler[] }>("/api/handlers");
  return data.handlers;
}

export async function fetchInstructions(): Promise<string> {
  const data = await getJson<{ instructions: string }>("/api/instructions");
  return data.instructions;
}

export async function signOffClaim(
  claimId: string,
  handlerId: string,
): Promise<ClaimDetail> {
  const response = await fetch(
    `/api/claims/${encodeURIComponent(claimId)}/sign-off`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handler_id: handlerId }),
    },
  );
  if (!response.ok) {
    throw new Error(await errorDetail(response));
  }
  return (await response.json()) as ClaimDetail;
}
