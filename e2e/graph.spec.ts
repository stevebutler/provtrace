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

  test("scrolls the page over the graph canvas, zooms via minimap, and clamps zoom bounds (#50)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.goto("./#/graph");

    const pane = page.locator(".react-flow__pane");
    const viewport = page.locator(".react-flow__viewport");
    await expect(pane).toBeVisible();
    await expect(page.locator('.react-flow__node[data-id="entity:release:v1.0.1"]')).toBeVisible();
    const getScale = async () => {
      const transform = await viewport.evaluate((el) => getComputedStyle(el).transform);
      const matrix = transform.match(/matrix\(([^,]+),/);
      return matrix ? Number.parseFloat(matrix[1]) : 1;
    };

    // Wait for the ELK fitView animation to zoom out and stabilize.
    await expect
      .poll(async () => {
        const first = await getScale();
        if (first >= 0.9) return false;
        await page.waitForTimeout(150);
        const second = await getScale();
        return second < 0.9 && Math.abs(second - first) < 0.002;
      })
      .toBe(true);

    const initialScale = await getScale();
    const initialScrollY = await page.evaluate(() => window.scrollY);
    expect(initialScrollY).toBe(0);

    const paneBox = await pane.boundingBox();
    expect(paneBox).not.toBeNull();
    await page.mouse.move(paneBox!.x + paneBox!.width / 2, paneBox!.y + paneBox!.height / 2);
    await page.mouse.wheel(0, 300);

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const afterCanvasWheelScale = await getScale();
    expect(Math.abs(afterCanvasWheelScale - initialScale)).toBeLessThan(0.01);

    const minimap = page.locator(".react-flow__minimap");
    await minimap.scrollIntoViewIfNeeded();
    await expect(minimap).toBeVisible();
    const minimapBox = await minimap.boundingBox();
    expect(minimapBox).not.toBeNull();
    await page.mouse.move(
      minimapBox!.x + minimapBox!.width / 2,
      minimapBox!.y + minimapBox!.height / 2,
    );
    await page.mouse.wheel(0, -180);
    await expect.poll(getScale).toBeGreaterThan(initialScale);

    // Clamp upper and lower bounds using the bottom-left controls.
    const zoomIn = page.locator(".react-flow__controls-zoomin");
    const zoomOut = page.locator(".react-flow__controls-zoomout");
    for (let i = 0; i < 16 && (await zoomIn.isEnabled()); i++) {
      await zoomIn.click();
    }
    await expect(zoomIn).toBeDisabled();
    await expect.poll(getScale).toBeCloseTo(1.1, 2);

    for (let i = 0; i < 20 && (await zoomOut.isEnabled()); i++) {
      await zoomOut.click();
    }
    await expect(zoomOut).toBeDisabled();
    await expect.poll(getScale).toBeCloseTo(0.35, 2);
  });

  test("distinguishes the lineage-focus root node from the selected node (#39)", async ({
    page,
  }) => {
    await page.goto("./#/graph");
    await page
      .getByRole("group", { name: "Release filter" })
      .getByRole("button", { name: "v1.0.0 (Clean)" })
      .click();

    const deployNode = page.locator('.react-flow__node[data-id="activity:deploy:DEP-100"]');
    await expect(deployNode).toBeVisible();
    await deployNode.click();

    const nodeInspector = page.getByRole("complementary", { name: "Node inspector" });
    await expect(nodeInspector).toBeVisible();
    await nodeInspector.getByRole("button", { name: "Full Lineage" }).click();

    await expect(deployNode.locator('[data-focus-root="true"]')).toContainText("Lineage Focus");
    const topFocusChip = page.getByRole("button", { name: /Focus: DEP-100/ });
    await expect(topFocusChip).toBeVisible();
    await expect(nodeInspector.getByRole("button", { name: "Full Lineage" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Selecting another node keeps the focus root pin on DEP-100 and clears pressed state.
    const reqNode = page.locator('.react-flow__node[data-id="entity:req:REQ-001"]');
    await expect(reqNode).toBeVisible();
    await reqNode.click();

    await expect(deployNode.locator('[data-focus-root="true"]')).toBeVisible();
    await expect(reqNode.locator('[data-focus-root="true"]')).toHaveCount(0);
    await expect(nodeInspector.getByRole("button", { name: "Full Lineage" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(nodeInspector.getByRole("button", { name: "1-Hop" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(nodeInspector.getByText("Full Lineage focus:")).toBeVisible();

    await topFocusChip.click();
    await expect(nodeInspector.getByRole("button", { name: "Full Lineage" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Open an edge inside the lineage via the inspector relation pill.
    await nodeInspector
      .locator("ul li button")
      .filter({ hasText: /^used$/ })
      .first()
      .click();
    const edgeInspector = page.getByRole("complementary", { name: "Edge inspector" });
    await expect(edgeInspector).toBeVisible();
    await expect(edgeInspector.getByText("Full Lineage focus:")).toBeVisible();
    await edgeInspector
      .getByRole("button", { name: "DEP-100: Deploy v1.0.0 → staging", exact: true })
      .click();
    await expect(nodeInspector.getByRole("button", { name: "Full Lineage" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
