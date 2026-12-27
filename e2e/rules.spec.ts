import { expect, test } from "@playwright/test";

test.describe("Governance Rules Studio view", () => {
  test("switches rules, syncs visual blocks with JSON DSL, and updates live What-If delta", async ({
    page,
  }) => {
    await page.goto("./#/rules");

    await expect(page.getByRole("heading", { name: "Governance Rules Studio" })).toBeVisible();
    const catalog = page.getByRole("complementary", { name: "Rule catalog" });
    for (const code of ["GOV-001", "GOV-002", "GOV-003", "GOV-004", "GOV-005", "GOV-006"]) {
      await expect(catalog.getByText(code, { exact: true })).toBeVisible();
    }

    await catalog.getByRole("button", { name: /GOV-004/ }).click();
    const preview = page.getByRole("region", { name: "Live What-If Impact Preview" });
    await expect(preview.getByText("No delta")).toBeVisible();

    const delegationCheckbox = page.getByRole("checkbox", { name: /actedOnBehalfOf/i });
    await expect(delegationCheckbox).toBeChecked();
    await delegationCheckbox.uncheck();

    await expect(
      page.getByText(/without following actedOnBehalfOf delegations/i),
    ).toBeVisible();
    await expect(preview.getByText("-1 resolved")).toBeVisible();
    await expect(preview.getByText("Workspace: 6 → 5 findings")).toBeVisible();

    await page.getByRole("button", { name: "JSON DSL" }).click();
    await expect(page.getByLabel("Rule JSON DSL")).toContainText('"followDelegation": false');
  });

  test("simulates a new unsaved draft rule and jumps from What-If preview to graph", async ({
    page,
  }) => {
    await page.goto("./#/rules");

    await page.getByRole("button", { name: "+ New Rule" }).click();
    await expect(page.getByLabel("Code")).toHaveValue("GOV-007");
    await expect(page.getByText("Unsaved draft")).toBeVisible();

    const preview = page.getByRole("region", { name: "Live What-If Impact Preview" });
    await expect(preview.getByText("Simulating draft as active")).toBeVisible();
    await expect(preview.getByText("+1 new")).toBeVisible();
    await expect(preview.getByText("Workspace: 6 → 7 findings")).toBeVisible();

    await preview.getByRole("button", { name: "Inspect in Graph →" }).first().click();
    await expect(page).toHaveURL(/#\/graph$/);
    await expect(page.getByRole("button", { name: "Clear Lineage Focus ×" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Node inspector" })).toBeVisible();
  });
});
