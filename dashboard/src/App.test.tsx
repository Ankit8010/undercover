import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import {
  jsonResponse,
  makeClaimDetail,
  makeClaims,
  makeCustomer,
  makeHandlers,
  makePolicy,
} from "./test-fixtures";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("navigates between the queue and the instructions", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string) => {
      if (input === "/api/claims") {
        return Promise.resolve(jsonResponse({ claims: makeClaims() }));
      }
      return Promise.resolve(
        jsonResponse({ instructions: "Read the claim first." }),
      );
    }),
  );
  render(<App />);
  expect(await screen.findByText("Claims queue")).toBeDefined();
  expect(screen.getByRole("heading", { name: "UnderCover" })).toBeDefined();
  expect(
    screen.getByRole("button", { name: "Claims" }).getAttribute("aria-current"),
  ).toBe("page");

  fireEvent.click(screen.getByRole("button", { name: "Agent instructions" }));
  expect(await screen.findByText("Read the claim first.")).toBeDefined();
  expect(
    screen.getByRole("heading", { name: "Agent instructions" }),
  ).toBeDefined();
  expect(
    screen
      .getByRole("button", { name: "Agent instructions" })
      .getAttribute("aria-current"),
  ).toBe("page");

  fireEvent.click(screen.getByRole("button", { name: "Claims" }));
  expect(await screen.findByText("Claims queue")).toBeDefined();
});

it("opens a claim from the queue and returns to the queue", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string) => {
      if (input === "/api/claims") {
        return Promise.resolve(jsonResponse({ claims: makeClaims() }));
      }
      if (input === "/api/claims/CLM-1001") {
        return Promise.resolve(jsonResponse(makeClaimDetail()));
      }
      if (input === "/api/policies/POL-2001") {
        return Promise.resolve(jsonResponse(makePolicy()));
      }
      if (input === "/api/customers/CUS-3001") {
        return Promise.resolve(jsonResponse(makeCustomer()));
      }
      if (input === "/api/handlers") {
        return Promise.resolve(jsonResponse({ handlers: makeHandlers() }));
      }
      return Promise.reject(new Error(`Unexpected request ${input}`));
    }),
  );
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "CLM-1001" }));
  expect(
    await screen.findByRole("heading", { name: "CLM-1001" }),
  ).toBeDefined();
  expect(screen.getByText("No decision has been recorded yet.")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "All claims" }));
  expect(await screen.findByText("Claims queue")).toBeDefined();
});
