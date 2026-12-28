import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InstructionsPage } from "./InstructionsPage";
import { jsonResponse } from "./test-fixtures";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows the instructions read only", async () => {
  const text = "# UnderCover Agent instructions\n\nRead the claim.";
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(jsonResponse({ instructions: text }))),
  );
  const { container } = render(<InstructionsPage />);
  expect(await screen.findByText("Agent instructions")).toBeDefined();
  const pre = container.querySelector("pre");
  expect(pre?.textContent).toBe(text);
  expect(
    container.querySelectorAll("input, textarea, select, button"),
  ).toHaveLength(0);
});

it("shows loading while the instructions load", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => undefined)),
  );
  render(<InstructionsPage />);
  expect(screen.getByText("Loading instructions...")).toBeDefined();
});

it("shows an error when the instructions cannot load", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("Backend offline."))),
  );
  render(<InstructionsPage />);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe("Could not load the instructions.");
});
