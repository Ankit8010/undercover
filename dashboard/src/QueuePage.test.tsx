import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QueuePage } from "./QueuePage";
import { jsonResponse, makeClaims } from "./test-fixtures";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows the queue in order with statuses and decisions", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(jsonResponse({ claims: makeClaims() }))),
  );
  render(<QueuePage />);
  expect(await screen.findByText("Claims queue")).toBeDefined();
  expect(screen.getByText("4 claims in the queue")).toBeDefined();
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows).toHaveLength(4);
  expect(rows[0].textContent).toContain("CLM-1001");
  expect(rows[0].textContent).toContain("Maya Patel");
  expect(rows[0].textContent).toContain(
    "Flight home canceled by the airline, rebooked the next morning",
  );
  expect(rows[0].textContent).toContain("$420.00");
  expect(rows[0].textContent).toContain("Waiting");
  expect(rows[1].textContent).toContain("In progress");
  expect(rows[2].textContent).toContain("Waiting for sign-off");
  expect(rows[2].textContent).toContain("Approve $1,250.00");
  expect(rows[3].textContent).toContain("Decided");
  expect(rows[3].textContent).toContain("Decline");
  expect(rows[3].textContent).not.toContain("$0.00");
});

it("shows loading while the queue loads", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => undefined)),
  );
  render(<QueuePage />);
  expect(screen.getByText("Loading claims...")).toBeDefined();
});

it("shows an error when the queue cannot load", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        jsonResponse({ detail: "Claim service unavailable." }, 500),
      ),
    ),
  );
  render(<QueuePage />);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe(
    "Could not load the claims. Check that the backend is running.",
  );
});

it("shows an error when the request fails", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("offline"))),
  );
  render(<QueuePage />);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe(
    "Could not load the claims. Check that the backend is running.",
  );
});

it("refreshes the queue and keeps it when a refresh fails", async () => {
  const first = makeClaims();
  const updated = [{ ...first[0], status: "in_progress" as const }];
  let calls = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      calls += 1;
      if (calls === 1) {
        return Promise.resolve(jsonResponse({ claims: first }));
      }
      if (calls === 2) {
        return Promise.resolve(jsonResponse({ claims: updated }));
      }
      return Promise.reject(new Error("Could not refresh the claims."));
    }),
  );
  render(<QueuePage refreshMs={10} />);
  expect(await screen.findByText("Waiting")).toBeDefined();
  await waitFor(() => {
    expect(screen.getByText("In progress")).toBeDefined();
  });
  await waitFor(() => {
    expect(screen.getByRole("alert").textContent).toBe(
      "Could not load the claims. Check that the backend is running.",
    );
  });
  expect(screen.getByText("CLM-1001")).toBeDefined();
});
