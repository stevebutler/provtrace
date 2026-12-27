import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test.describe("Provenance Graph view", () => {
  test("switches release presets and inspects node and edge compact URIs", async ({ page }) => {
    await page.goto("./#/graph");

    await expect(page.getByRole("heading", { name: "ProvTrace" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Provenance Graph" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByRole("complementary", { name: "Inspector empty state" })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);

    const commitNode = page.locator('.react-flow__node[data-id="activity:commit:c3hot99"]');
    await expect(commitNode).toBeVisible();
    await commitNode.click();

    const nodeInspector = page.getByRole("complementary", { name: "Node inspector" });
    await expect(nodeInspector).toBeVisible();
    await expect(nodeInspector.getByText("Ontology Types")).toBeVisible();
    await expect(nodeInspector.getByText("pt:CommitActivity")).toBeVisible();
    await expect(nodeInspector.getByText("prov:Activity")).toBeVisible();
    await expect(nodeInspector.getByText("sdio:Commit")).toBeVisible();

    // Switching presets directly clears stale selection so the new graph stays readable.
    const presetGroup = page.getByRole("group", { name: "Release filter" });
    await presetGroup.getByRole("button", { name: "v1.1.0-rc1 (AI)" }).click();

    await expect(page.getByRole("complementary", { name: "Inspector empty state" })).toBeVisible();
    await expect(page.locator(".react-flow__node .opacity-25")).toHaveCount(0);
    await expect(page.locator('.react-flow__node[data-id="entity:pr:12"]')).toBeVisible();
    const delegationEdgeLabel = page
      .locator(".react-flow__edgelabel-renderer button")
      .filter({ hasText: "actedOnBehalfOf" })
      .first();
    await expect(delegationEdgeLabel).toBeVisible();
    await delegationEdgeLabel.click();

    const edgeInspector = page.getByRole("complementary", { name: "Edge inspector" });
    await expect(edgeInspector).toBeVisible();
    await expect(edgeInspector.getByText("prov:actedOnBehalfOf")).toBeVisible();
    await expect(edgeInspector.getByText("Mapped Terms")).toBeVisible();

    await presetGroup.getByRole("button", { name: "v1.0.0 (Clean)" }).click();
    await expect(page.locator('.react-flow__node[data-id="entity:release:v1.0.0"]')).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);

    await presetGroup.getByRole("button", { name: "All Releases" }).click();
    await expect(page.locator('.react-flow__node[data-id="entity:release:v1.0.1"]')).toBeVisible();
    await expect(page.locator('.react-flow__node[data-id="entity:release:v1.1.0-rc1"]')).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("supports right-click 1-hop focus and clearing focus", async ({ page }) => {
    await page.goto("./#/graph");

    const releaseNode = page.locator('.react-flow__node[data-id="entity:release:v1.0.1"]');
    await expect(releaseNode).toBeVisible();
    const initialCount = await page.locator(".react-flow__node").count();

    await releaseNode.click({ button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Focus 1-Hop Neighborhood" }).click();

    const clearFocus = page.getByRole("button", { name: "Clear 1-Hop Focus ×" });
    await expect(clearFocus).toBeVisible();
    await expect
      .poll(async () => page.locator(".react-flow__node").count())
      .toBeLessThan(initialCount);

    await clearFocus.click();
    await expect(clearFocus).toBeHidden();
    await expect
      .poll(async () => page.locator(".react-flow__node").count())
      .toBe(initialCount);
  });

  test("keeps Full Lineage nodes and edges readable after switching from 1-hop", async ({
    page,
  }) => {
    await page.goto("./#/graph");

    const commitNode = page.locator('.react-flow__node[data-id="activity:commit:c3c4d52"]');
    const releaseNode = page.locator('.react-flow__node[data-id="entity:release:v1.0.1"]');
    await expect(commitNode).toBeVisible();
    await expect(releaseNode).toBeVisible();

    await commitNode.click();
    const nodeInspector = page.getByRole("complementary", { name: "Node inspector" });
    await expect(nodeInspector).toBeVisible();
    // Unfocused spotlight dims nodes beyond 1 hop.
    await expect(releaseNode.locator(".opacity-25")).toBeVisible();

    await nodeInspector.getByRole("button", { name: "1-Hop" }).click();
    await expect(page.getByRole("button", { name: "Clear 1-Hop Focus ×" })).toBeVisible();

    await nodeInspector.getByRole("button", { name: "Full Lineage" }).click();
    await expect(page.getByRole("button", { name: "Clear Lineage Focus ×" })).toBeVisible();

    await expect(releaseNode).toBeVisible();
    await expect(releaseNode.locator(".opacity-100")).toBeVisible();
    await expect(page.locator(".react-flow__node .opacity-25")).toHaveCount(0);

    const edgeOpacities = await page
      .locator(".react-flow__edge-path")
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity));
    expect(edgeOpacities.length).toBeGreaterThan(0);
    for (const opacity of edgeOpacities) {
      expect(opacity).toBe("1");
    }

    const edgeLabelButtons = page.locator(".react-flow__edgelabel-renderer button");
    await expect(edgeLabelButtons).toHaveCount(edgeOpacities.length);
    await expect(edgeLabelButtons.filter({ hasText: "hadMember" }).first()).toBeVisible();
  });

  test("downloads valid, email-redacted JSON-LD and Turtle exports", async ({ page }) => {
    await page.goto("./#/graph");
    await page.getByRole("group", { name: "Release filter" }).getByRole("button", { name: "All Releases" }).click();
    await expect(page.locator('.react-flow__node[data-id="entity:release:v1.0.1"]')).toBeVisible();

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
    expect(parsed["@context"]).toHaveProperty("sdio");
    expect(parsed["@context"]).toHaveProperty("pt");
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
    expect(turtleText).toContain("@prefix sdio:");
    expect(turtleText).toContain("@prefix pt:");
    expect(turtleText).not.toContain("@acme.dev");
    await expect(page.getByRole("status")).toContainText(".ttl");
  });
});
