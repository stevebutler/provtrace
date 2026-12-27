import { expect, test } from "@playwright/test";
import { captureWalkthroughStep, WALKTHROUGH_VIEWPORT } from "./capture";

const GUIDE_SLUG = "test-rule-what-if";

test.use({ viewport: WALKTHROUGH_VIEWPORT });

test("walkthrough: docs/how-to/test-rule-what-if.adoc", async ({ page }) => {
  // Step 1: Open Governance Rules Studio and verify all six seeded rules.
  await page.goto("./#/rules");
  await expect(page.getByRole("heading", { name: "Governance Rules Studio" })).toBeVisible();
  const catalog = page.getByRole("complementary", { name: "Rule catalog" });
  for (const code of ["GOV-001", "GOV-002", "GOV-003", "GOV-004", "GOV-005", "GOV-006"]) {
    await expect(catalog.getByText(code, { exact: true })).toBeVisible();
  }
  await captureWalkthroughStep(page, GUIDE_SLUG, "01-rules-catalog");

  // Step 2: Select GOV-004 and confirm the baseline preview.
  await catalog.getByRole("button", { name: /GOV-004/ }).click();
  const preview = page.getByRole("region", { name: "Live What-If Impact Preview" });
  await expect(preview.getByText("No delta")).toBeVisible();
  await expect(preview.getByText("entity:pr:11")).toBeVisible();
  await expect(preview.getByText("entity:pr:12")).toBeVisible();
  await captureWalkthroughStep(page, GUIDE_SLUG, "02-gov-004-baseline");

  // Step 3: Uncheck actedOnBehalfOf delegation and confirm the live delta.
  const delegationCheckbox = page.getByRole("checkbox", { name: /actedOnBehalfOf/i });
  await expect(delegationCheckbox).toBeChecked();
  await delegationCheckbox.uncheck();

  await expect(page.getByText(/without following actedOnBehalfOf delegations/i)).toBeVisible();
  await expect(preview.getByText("-1 resolved")).toBeVisible();
  await expect(preview.getByText("Workspace: 6 → 5 findings")).toBeVisible();
  await captureWalkthroughStep(page, GUIDE_SLUG, "03-gov-004-whatif-delta");

  // Step 4: Inspect the synced read-only JSON DSL output.
  await page.getByRole("button", { name: "JSON DSL" }).click();
  await expect(page.getByLabel("Rule JSON DSL")).toContainText('"followDelegation": false');
  await captureWalkthroughStep(page, GUIDE_SLUG, "04-gov-004-json-dsl");

  // Step 5: Simulate a new unsaved GOV-007 draft rule.
  await page.getByRole("button", { name: "+ New Rule" }).click();
  await expect(page.getByLabel("Code")).toHaveValue("GOV-007");
  await expect(page.getByText("Unsaved draft")).toBeVisible();
  await expect(preview.getByText("Simulating draft as active")).toBeVisible();
  await expect(preview.getByText("+1 new")).toBeVisible();
  await expect(preview.getByText("Workspace: 6 → 7 findings")).toBeVisible();
  await captureWalkthroughStep(page, GUIDE_SLUG, "05-new-draft-whatif");
});
