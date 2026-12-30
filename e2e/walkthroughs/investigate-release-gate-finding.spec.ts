import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { captureWalkthroughStep, WALKTHROUGH_VIEWPORT } from "./capture";

const GUIDE_SLUG = "investigate-release-gate-finding";

test.use({ viewport: WALKTHROUGH_VIEWPORT });

test("walkthrough: docs/how-to/investigate-release-gate-finding.adoc", async ({ page }) => {
  // Step 1: Open the Release Gate tab.
  await page.goto("./");
  await page.getByRole("tab", { name: "Release Gate" }).click();
  await expect(page).toHaveURL(/#\/gate$/);
  await expect(page.getByRole("heading", { name: "Release Gate & Findings" })).toBeVisible();

  // Step 2: Filter Active Findings to v1.0.1 (FAIL · 4) via the Release combobox.
  const releaseCombobox = page.getByRole("combobox", { name: "Release" });
  await releaseCombobox.click();
  await page.getByRole("option", { name: /v1\.0\.1.*FAIL · 4/i }).click();
  const findingsRegion = page.getByRole("region", { name: /Active Findings/i });
  await expect(findingsRegion).toBeVisible();
  await captureWalkthroughStep(page, GUIDE_SLUG, "01-release-gate");

  // Step 3: Jump from GOV-004 on entity:pr:11 into the Provenance Graph (1-Hop).
  const pr11FindingRow = findingsRegion
    .locator("tr")
    .filter({ hasText: "GOV-004" })
    .filter({ hasText: "entity:pr:11" });
  await expect(pr11FindingRow).toBeVisible();
  await pr11FindingRow.getByRole("button", { name: "Inspect in Graph →" }).click();

  await expect(page).toHaveURL(/#\/graph$/);
  await expect(page.getByRole("button", { name: "Clear 1-Hop Focus ×" })).toBeVisible();
  const nodeInspector = page.getByRole("complementary", { name: "Node inspector" });
  await expect(nodeInspector).toBeVisible();
  await expect(nodeInspector.getByText("pt:PullRequest")).toBeVisible();
  await expect(nodeInspector.getByText("prov:Entity")).toBeVisible();
  await expect(nodeInspector.getByText("sdio:ChangeRequest")).toBeVisible();
  await captureWalkthroughStep(page, GUIDE_SLUG, "02-graph-1hop-inspector");

  // Step 4: Inspect the wasAttributedTo edge label and mapped compact URIs.
  const attributedEdgeLabel = page
    .locator(".react-flow__edgelabel-renderer button")
    .filter({ hasText: "wasAttributedTo" })
    .first();
  await expect(attributedEdgeLabel).toBeVisible();
  await attributedEdgeLabel.click();

  const edgeInspector = page.getByRole("complementary", { name: "Edge inspector" });
  await expect(edgeInspector).toBeVisible();
  await expect(edgeInspector.getByText("prov:wasAttributedTo")).toBeVisible();
  await expect(edgeInspector.getByText("Mapped Terms")).toBeVisible();
  await expect(edgeInspector.getByText("sdio:authoredBy")).toBeVisible();
  await expect(edgeInspector.getByText("pt:authorRole")).toBeVisible();
  await captureWalkthroughStep(page, GUIDE_SLUG, "03-edge-inspector");

  // Step 5: Return to PR #11 via Connected Nodes and expand to Full Lineage.
  await edgeInspector.getByRole("button", { name: /From · PullRequest.*PR #11/ }).click();
  await expect(nodeInspector).toBeVisible();
  await nodeInspector.getByRole("button", { name: "Full Lineage" }).click();

  await expect(page.getByRole("button", { name: "Clear Lineage Focus ×" })).toBeVisible();
  await expect(page.locator('.react-flow__node[data-id="entity:req:REQ-001"]')).toBeVisible();
  await expect(page.locator(".react-flow__node .opacity-25")).toHaveCount(0);
  await captureWalkthroughStep(page, GUIDE_SLUG, "04-graph-full-lineage");

  // Step 6: Export email-redacted JSON-LD and Turtle evidence.
  const jsonLdDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON-LD" }).click();
  const jsonLdDownload = await jsonLdDownloadPromise;
  expect(jsonLdDownload.suggestedFilename()).toMatch(/\.jsonld$/);
  const jsonLdPath = await jsonLdDownload.path();
  expect(jsonLdPath).not.toBeNull();
  const jsonLdText = await readFile(jsonLdPath!, "utf8");
  expect(jsonLdText).not.toContain("@acme.dev");
  const parsed = JSON.parse(jsonLdText) as {
    "@context"?: Record<string, unknown>;
    "@graph"?: unknown[];
  };
  expect(parsed["@context"]).toHaveProperty("prov");
  expect(Array.isArray(parsed["@graph"]) && parsed["@graph"].length > 0).toBe(true);
  await expect(page.getByRole("status")).toContainText(".jsonld");

  const turtleDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Turtle" }).click();
  const turtleDownload = await turtleDownloadPromise;
  expect(turtleDownload.suggestedFilename()).toMatch(/\.ttl$/);
  const turtlePath = await turtleDownload.path();
  expect(turtlePath).not.toBeNull();
  const turtleText = await readFile(turtlePath!, "utf8");
  expect(turtleText).toContain("@prefix prov:");
  expect(turtleText).not.toContain("@acme.dev");
  await expect(page.getByRole("status")).toContainText(".ttl");
  await captureWalkthroughStep(page, GUIDE_SLUG, "05-graph-export");
});
