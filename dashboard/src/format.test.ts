import { expect, it } from "vitest";
import {
  claimTypeLabel,
  DECISION_LABELS,
  formatMoney,
  formatTime,
  STATUS_LABELS,
} from "./format";

it("formats money in US dollars", () => {
  expect(formatMoney(1250)).toBe("$1,250.00");
  expect(formatMoney(420)).toBe("$420.00");
});

it("formats step times", () => {
  expect(formatTime("2026-06-18T14:05:09+00:00")).toMatch(
    /\d{1,2}:\d{2}:\d{2}/,
  );
});

it("labels statuses and decisions", () => {
  expect(STATUS_LABELS.waiting).toBe("Waiting");
  expect(STATUS_LABELS.in_progress).toBe("In progress");
  expect(STATUS_LABELS.awaiting_signoff).toBe("Waiting for sign-off");
  expect(STATUS_LABELS.decided).toBe("Decided");
  expect(DECISION_LABELS.approve).toBe("Approve");
  expect(DECISION_LABELS.decline).toBe("Decline");
  expect(DECISION_LABELS.refer).toBe("Refer");
});

it("labels claim types with a fallback", () => {
  expect(claimTypeLabel("trip_delay")).toBe("Trip delay");
  expect(claimTypeLabel("baggage")).toBe("Baggage and personal effects");
  expect(claimTypeLabel("unusual_type")).toBe("unusual type");
});
