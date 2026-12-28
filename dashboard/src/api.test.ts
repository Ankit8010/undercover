import { afterEach, expect, it, vi } from "vitest";
import {
  fetchClaim,
  fetchClaims,
  fetchCustomer,
  fetchHandlers,
  fetchInstructions,
  fetchPolicy,
  signOffClaim,
} from "./api";
import {
  jsonResponse,
  makeClaimDetail,
  makeClaims,
  makeCustomer,
  makeHandlers,
  makePolicy,
} from "./test-fixtures";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(handler: (input: string, init?: RequestInit) => Response) {
  const mock = vi.fn((input: string, init?: RequestInit) =>
    Promise.resolve(handler(input, init)),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}

it("fetches the queue and one claim", async () => {
  const claims = makeClaims();
  const detail = makeClaimDetail();
  const mock = stubFetch((input) =>
    input === "/api/claims" ? jsonResponse({ claims }) : jsonResponse(detail),
  );
  expect(await fetchClaims()).toEqual(claims);
  expect(await fetchClaim("CLM-1001")).toEqual(detail);
  expect(mock).toHaveBeenCalledWith("/api/claims/CLM-1001");
});

it("fetches the policy, customer, handlers and instructions", async () => {
  const policy = makePolicy();
  const customer = makeCustomer();
  const handlers = makeHandlers();
  stubFetch((input) => {
    if (input === "/api/policies/POL-2001") return jsonResponse(policy);
    if (input === "/api/customers/CUS-3001") return jsonResponse(customer);
    if (input === "/api/handlers") return jsonResponse({ handlers });
    return jsonResponse({ instructions: "Read the claim." });
  });
  expect(await fetchPolicy("POL-2001")).toEqual(policy);
  expect(await fetchCustomer("CUS-3001")).toEqual(customer);
  expect(await fetchHandlers()).toEqual(handlers);
  expect(await fetchInstructions()).toBe("Read the claim.");
});

it("signs off a payout with the chosen handler", async () => {
  const updated = makeClaimDetail({
    status: "decided",
    decision: "approve",
    payout: 1250,
    paid_amount: 1250,
  });
  const mock = stubFetch(() => jsonResponse(updated));
  expect(await signOffClaim("CLM-1001", "HND-01")).toEqual(updated);
  const call = mock.mock.calls[0];
  expect(call[0]).toBe("/api/claims/CLM-1001/sign-off");
  expect(call[1]?.method).toBe("POST");
  expect(call[1]?.body).toBe(JSON.stringify({ handler_id: "HND-01" }));
});

it("throws the backend message on an error", async () => {
  stubFetch(() =>
    jsonResponse({ detail: "Claim CLM-1001 was not found." }, 404),
  );
  await expect(fetchClaim("CLM-1001")).rejects.toThrow(
    "Claim CLM-1001 was not found.",
  );
});

it("falls back to the status when there is no message", async () => {
  stubFetch(() => jsonResponse({}, 500));
  await expect(fetchClaims()).rejects.toThrow("Request failed (500).");
});
