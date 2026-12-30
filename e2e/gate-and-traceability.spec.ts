import { expect, test } from "@playwright/test";

test.describe("Release Gate and Traceability Matrix views", () => {
  test("filters Release Gate findings by release and jumps to Provenance Graph", async ({ page }) => {
    await page.goto("./");

    await page.getByRole("tab", { name: "Release Gate" }).click();
    await expect(page).toHaveURL(/#\/gate$/);
    await expect(page.getByRole("heading", { name: "Release Gate & Findings" })).toBeVisible();

    const releaseCombobox = page.getByRole("combobox", { name: "Release" });
    await expect(releaseCombobox).toHaveValue("All Releases");

    await releaseCombobox.click();
    await page.getByRole("option", { name: /v1\.0\.0.*GATE PASS/i }).click();
    await expect(
      page.getByText("Zero governance findings for v1.0.0. Release gate passed."),
    ).toBeVisible();

    await releaseCombobox.fill("1.0.1");
    await releaseCombobox.press("Enter");
    await expect(releaseCombobox).toHaveValue("v1.0.1");
    const findingsRegion = page.getByRole("region", { name: /Active Findings/i });
    await expect(findingsRegion).toBeVisible();

    const inspectButton = findingsRegion.getByRole("button", { name: "Inspect in Graph →" }).first();
    await expect(inspectButton).toBeVisible();
    await inspectButton.click();

    await expect(page).toHaveURL(/#\/graph$/);
    await expect(page.getByRole("complementary", { name: "Node inspector" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Clear 1-Hop Focus ×" })).toBeVisible();
  });

  test("renders Traceability Matrix scrollable region, cross-links, and Feedback link", async ({
    page,
  }) => {
    await page.goto("./#/traceability");

    await expect(
      page.getByRole("heading", { name: "Requirements Traceability Matrix" }),
    ).toBeVisible();

    const matrixRegion = page.getByRole("region", { name: "Requirements Traceability Matrix" });
    await expect(matrixRegion).toBeVisible();
    await expect(matrixRegion).toHaveAttribute("tabindex", "0");
    await expect(matrixRegion.getByText("REQ-001", { exact: true })).toBeVisible();

    const feedbackLink = page.getByRole("link", { name: /Feedback \(GitHub Issue\)/ });
    await expect(feedbackLink).toHaveAttribute(
      "href",
      "https://github.com/stevebutler/provtrace/issues/new",
    );

    const reqRow = matrixRegion.locator("tr").filter({ hasText: "REQ-001" });
    await reqRow.getByRole("button", { name: "Trace in Graph →" }).click();

    await expect(page).toHaveURL(/#\/graph$/);
    const nodeInspector = page.getByRole("complementary", { name: "Node inspector" });
    await expect(nodeInspector).toBeVisible();
    await expect(nodeInspector.getByText("pt:Requirement")).toBeVisible();
    await expect(page.getByRole("button", { name: "Clear Lineage Focus ×" })).toBeVisible();
  });
});
