import type { ClaimStatus, Decision } from "./api";

const MONEY = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatMoney(amount: number): string {
  return MONEY.format(amount);
}

export function formatTime(at: string): string {
  return new Date(at).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export const STATUS_LABELS: Record<ClaimStatus, string> = {
  waiting: "Waiting",
  in_progress: "In progress",
  awaiting_signoff: "Waiting for sign-off",
  decided: "Decided",
};

export const DECISION_LABELS: Record<Decision, string> = {
  approve: "Approve",
  decline: "Decline",
  refer: "Refer",
};

export const CLAIM_TYPE_LABELS: Record<string, string> = {
  baggage: "Baggage and personal effects",
  baggage_delay: "Baggage delay",
  emergency_medical: "Emergency medical",
  passport: "Passport and travel documents",
  trip_cancellation: "Trip cancellation",
  trip_delay: "Trip delay",
  trip_interruption: "Trip interruption",
};

export function claimTypeLabel(claimType: string): string {
  return CLAIM_TYPE_LABELS[claimType] ?? claimType.replaceAll("_", " ");
}
