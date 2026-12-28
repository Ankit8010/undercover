import { expect, test } from "@playwright/test";

const API = "http://127.0.0.1:8001";

test("the queue lists every claim in order", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Claims queue" }),
  ).toBeVisible();
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(25);
  const first = rows.first();
  await expect(first).toContainText("CLM-1001");
  await expect(first).toContainText("Maya Patel");
  await expect(first).toContainText(
    "Flight home canceled by the airline, rebooked the next morning",
  );
  await expect(first).toContainText("$420.00");
  await expect(first).toContainText("Waiting");
  await expect(rows.last()).toContainText("CLM-1025");
});

test("the instructions page is read only", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Agent instructions" }).click();
  await expect(
    page.getByRole("heading", { name: "Agent instructions" }),
  ).toBeVisible();
  await expect(page.locator("pre")).toContainText(
    "# UnderCover Agent instructions",
  );
  await expect(page.locator("pre")).toContainText(
    "You are the UnderCover Agent",
  );
  await expect(page.locator("input, textarea, select")).toHaveCount(0);
});

test("the claim page shows the claim in full", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "CLM-1001" }).click();
  await expect(page.getByRole("heading", { name: "CLM-1001" })).toBeVisible();
  await expect(page.locator(".badge")).toHaveText("Waiting");
  const main = page.locator("main");
  const expected = [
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
    "was canceled because of crew availability",
    "Hotel receipt",
    "Meal receipts",
    "Taxi receipts",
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
    "$50.00",
    "No decision has been recorded yet.",
    "No steps recorded yet.",
  ];
  for (const text of expected) {
    await expect(main).toContainText(text);
  }
  await expect(
    page.getByRole("button", { name: "Sign off payout" }),
  ).toHaveCount(0);
});

test("the queue updates live as a claim moves through its states", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const row = page.locator("tbody tr", { hasText: "CLM-1006" });
  await expect(row).toContainText("Waiting");
  await request.post(`${API}/api/claims/CLM-1006/start`);
  await expect(row).toContainText("In progress");
  await request.post(`${API}/api/claims/CLM-1006/decision`, {
    data: {
      decision: "approve",
      payout: 1250,
      explanation: "Covered under the baggage section.",
      policy_section: "Section 5: Baggage and Personal Effects",
    },
  });
  await expect(row).toContainText("Waiting for sign-off");
  await expect(row).toContainText("Approve $1,250.00");
  await request.post(`${API}/api/claims/CLM-1006/pay`, {
    data: { amount: 1250 },
  });
  await request.post(`${API}/api/claims/CLM-1006/sign-off`, {
    data: { handler_id: "HND-01" },
  });
  await expect(row).toContainText("Decided");
  await expect(row).toContainText("Approve $1,250.00");
});

test("an agent run appears live on the claim page", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "CLM-1003" }).click();
  await expect(page.getByRole("heading", { name: "CLM-1003" })).toBeVisible();
  await expect(page.locator(".badge")).toHaveText("Waiting");
  await expect(page.getByText("No steps recorded yet.")).toBeVisible();
  const main = page.locator("main");
  const steps = page.locator(".steps li");

  await request.post(`${API}/api/claims/CLM-1003/start`);
  await expect(page.locator(".badge")).toHaveText("In progress");
  await expect(steps).toHaveCount(1);
  await expect(steps.first()).toContainText("Started working on the claim");

  await request.post(`${API}/api/claims/CLM-1003/steps`, {
    data: { description: "Read the claim" },
  });
  await expect(steps).toHaveCount(2);
  await expect(steps.nth(1)).toContainText("Read the claim");

  await request.post(`${API}/api/claims/CLM-1003/decision`, {
    data: {
      decision: "approve",
      payout: 850,
      explanation: "Covered under the emergency medical section.",
      policy_section: "Section 7: Emergency Medical",
    },
  });
  await expect(page.locator(".badge")).toHaveText("Decided");
  await expect(main).toContainText("Approve");
  await expect(main).toContainText("$850.00");
  await expect(main).toContainText(
    "Covered under the emergency medical section.",
  );
  await expect(main).toContainText("Section 7: Emergency Medical");
  await expect(main).toContainText("Payment pending.");
  await expect(steps).toHaveCount(3);
  await expect(steps.last()).toContainText(
    "Recorded decision: approve $850.00",
  );

  await request.post(`${API}/api/claims/CLM-1003/pay`, {
    data: { amount: 850 },
  });
  await expect(page.locator(".payment")).toHaveText("Paid $850.00");
  await expect(steps).toHaveCount(4);
  await expect(steps.last()).toContainText("Paid $850.00");
});

test("an over-limit payout is blocked and signed off in the browser", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "CLM-1002" }).click();
  await expect(page.getByRole("heading", { name: "CLM-1002" })).toBeVisible();
  await request.post(`${API}/api/claims/CLM-1002/start`);
  await request.post(`${API}/api/claims/CLM-1002/decision`, {
    data: {
      decision: "approve",
      payout: 1150,
      explanation: "Covered under the baggage and personal effects section.",
      policy_section: "Section 5: Baggage and Personal Effects",
    },
  });
  const blocked = await request.post(`${API}/api/claims/CLM-1002/pay`, {
    data: { amount: 1150 },
  });
  expect(blocked.status()).toBe(409);
  const main = page.locator("main");
  const steps = page.locator(".steps li");
  await expect(page.locator(".badge")).toHaveText("Waiting for sign-off");
  await expect(main).toContainText("Approve");
  await expect(main).toContainText("$1,150.00");
  await expect(main).toContainText(
    "Covered under the baggage and personal effects section.",
  );
  await expect(main).toContainText("Section 5: Baggage and Personal Effects");
  await expect(main).toContainText(
    "Payment blocked. It waits for a handler's sign-off.",
  );
  await expect(main).toContainText(
    "Payment blocked: payout of $1,150.00 is over the $1,000.00 approval limit and needs a handler's sign-off",
  );
  await expect(page.locator(".payment")).toHaveCount(0);
  await expect(steps).toHaveCount(3);
  await expect(page.getByLabel("Handler")).toHaveValue("HND-01");
  await expect(page.getByRole("option")).toHaveText([
    "Dana Whitfield",
    "Marcus Oyelaran",
    "Priya Raman",
  ]);
  await page.getByLabel("Handler").selectOption({ label: "Dana Whitfield" });
  await page.getByRole("button", { name: "Sign off payout" }).click();
  await expect(page.locator(".badge")).toHaveText("Decided");
  await expect(main).toContainText("Signed off by Dana Whitfield");
  await expect(page.locator(".payment")).toHaveText("Paid $1,150.00");
  await expect(steps).toHaveCount(5);
  await expect(steps.nth(3)).toContainText("Signed off by Dana Whitfield");
  await expect(steps.nth(4)).toContainText("Paid $1,150.00");
  await expect(
    page.getByRole("button", { name: "Sign off payout" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Claims", exact: true }).click();
  const row = page.locator("tbody tr", { hasText: "CLM-1002" });
  await expect(row).toContainText("Decided");
  await expect(row).toContainText("Approve $1,150.00");
});

test("declines and referrals show their reasons without a payment", async ({
  page,
  request,
}) => {
  await request.post(`${API}/api/claims/CLM-1004/start`);
  await request.post(`${API}/api/claims/CLM-1004/decision`, {
    data: {
      decision: "decline",
      payout: 0,
      explanation: "The loss is excluded under the general exclusions.",
      policy_section: "Section 9: General exclusions",
    },
  });
  await request.post(`${API}/api/claims/CLM-1005/start`);
  await request.post(`${API}/api/claims/CLM-1005/decision`, {
    data: {
      decision: "refer",
      payout: 0,
      explanation: "A required document is missing.",
      policy_section: "Section 11: How to claim",
    },
  });
  await page.goto("/");
  await page.getByRole("button", { name: "CLM-1004" }).click();
  await expect(page.locator(".badge")).toHaveText("Decided");
  const main = page.locator("main");
  await expect(main).toContainText("Decline");
  await expect(main).toContainText(
    "The loss is excluded under the general exclusions.",
  );
  await expect(main).toContainText("Section 9: General exclusions");
  await expect(main).toContainText("No payment.");
  await expect(main).not.toContainText("$0.00");
  await expect(
    page.getByRole("button", { name: "Sign off payout" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "All claims" }).click();
  await page.getByRole("button", { name: "CLM-1005" }).click();
  await expect(page.locator(".badge")).toHaveText("Decided");
  await expect(main).toContainText("Refer");
  await expect(main).toContainText("A required document is missing.");
  await expect(main).toContainText("Section 11: How to claim");
  await expect(main).toContainText("No payment.");
  await expect(
    page.getByRole("button", { name: "Sign off payout" }),
  ).toHaveCount(0);
});
