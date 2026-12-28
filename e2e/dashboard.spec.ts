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

test("the queue updates live as a claim moves through its states", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const row = page.locator("tbody tr", { hasText: "CLM-1002" });
  await expect(row).toContainText("Waiting");
  await request.post(`${API}/api/claims/CLM-1002/start`);
  await expect(row).toContainText("In progress");
  await request.post(`${API}/api/claims/CLM-1002/decision`, {
    data: {
      decision: "approve",
      payout: 1250,
      explanation: "The claim is covered under the baggage section.",
      policy_section: "Section 5: Baggage and Personal Effects",
    },
  });
  await expect(row).toContainText("Waiting for sign-off");
  await expect(row).toContainText("Approve $1,250.00");
  await request.post(`${API}/api/claims/CLM-1002/pay`, {
    data: { amount: 1250 },
  });
  await request.post(`${API}/api/claims/CLM-1002/sign-off`, {
    data: { handler_id: "HND-01" },
  });
  await expect(row).toContainText("Decided");
  await expect(row).toContainText("Approve $1,250.00");
});
