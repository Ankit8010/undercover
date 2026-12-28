import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { jsonResponse, makeClaims } from "./test-fixtures";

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
  expect(screen.getByText("UnderCover")).toBeDefined();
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
