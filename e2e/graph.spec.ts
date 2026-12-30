import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

async function selectRelease(page: Page, optionName: string) {
  const combobox = page.getByRole("combobox", { name: "Release" });
  await combobox.click();
  await page.getByRole("option", { name: new RegExp(optionName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }).click();
  await expect(combobox).toHaveValue(optionName);
}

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

    // Switching releases via the combobox clears stale selection so the new graph stays readable.
    const releaseCombobox = page.getByRole("combobox", { name: "Release" });
    await releaseCombobox.click();
    await releaseCombobox.fill("v1.1.0");
    await releaseCombobox.press("Enter");
    await expect(releaseCombobox).toHaveValue("v1.1.0-rc1");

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

    // Pressing Escape cancels filtering without changing the selected release.
    await releaseCombobox.click();
    await releaseCombobox.fill("v1.0.0");
    await releaseCombobox.press("Escape");
    await expect(releaseCombobox).toHaveValue("v1.1.0-rc1");

    await selectRelease(page, "v1.0.0");
    await expect(page.locator('.react-flow__node[data-id="entity:release:v1.0.0"]')).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);

    // Findings Only toggle filters separately and restores cleanly to All Releases.
    const findingsToggle = page.getByRole("button", { name: "Findings Only" });
    await findingsToggle.click();
    await expect(findingsToggle).toHaveAttribute("aria-pressed", "true");
    await expect(releaseCombobox).toHaveValue("");
    await findingsToggle.click();
    await expect(findingsToggle).toHaveAttribute("aria-pressed", "false");

    await selectRelease(page, "All Releases");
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
    await selectRelease(page, "All Releases");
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
    await selectRelease(page, "v1.0.0");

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

  test("keeps edge labels on top and preserves obstacle-avoiding routes after repeated node clicks (#57)", async ({
    page,
  }) => {
    await page.goto("./#/graph");
    await selectRelease(page, "All Releases");

    const commitNode = page.locator('.react-flow__node[data-id="activity:commit:c3c4d52"]');
    const issue3Node = page.locator('.react-flow__node[data-id="entity:issue:3"]');
    const viewport = page.locator(".react-flow__viewport");
    await expect(commitNode).toBeVisible();
    await expect(issue3Node).toBeVisible();

    const getScale = async () => {
      const transform = await viewport.evaluate((el) => getComputedStyle(el).transform);
      const matrix = transform.match(/matrix\(([^,]+),/);
      return matrix ? Number.parseFloat(matrix[1]) : 1;
    };
    await expect
      .poll(async () => {
        const first = await getScale();
        await page.waitForTimeout(150);
        const second = await getScale();
        return Math.abs(second - first) < 0.002;
      })
      .toBe(true);

    // First click selects c3c4d52.
    await commitNode.click();
    await expect(page.getByRole("complementary", { name: "Node inspector" })).toBeVisible();

    // Second click includes subtle pointer jitter to guard against accidental micro-drags.
    const commitBox = await commitNode.boundingBox();
    expect(commitBox).not.toBeNull();
    const cx = commitBox!.x + commitBox!.width / 2;
    const cy = commitBox!.y + commitBox!.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 3, cy + 2);
    await page.mouse.up();

    // Edge SVGs must never jump to React Flow's elevated zIndex: 1000.
    const edgeSvgZIndices = await page
      .locator(".react-flow__edges svg")
      .evaluateAll((els) => els.map((el) => Number.parseInt(getComputedStyle(el).zIndex || "0", 10) || 0));
    expect(edgeSvgZIndices.length).toBeGreaterThan(0);
    for (const z of edgeSvgZIndices) {
      expect(z).toBeLessThanOrEqual(2);
    }

    // Highlighted edge labels stay above edges and nodes and win hit-testing at their centers.
    const labelButtons = page.locator(".react-flow__edgelabel-renderer button");
    await expect(labelButtons.filter({ hasText: "wasAssociatedWith" }).first()).toBeVisible();
    await expect(labelButtons.filter({ hasText: "hadMember" }).first()).toBeVisible();
    await expect(labelButtons.filter({ hasText: "used" }).first()).toBeVisible();

    const hitChecks = await labelButtons.evaluateAll((els) =>
      els.map((el) => {
        const rect = el.getBoundingClientRect();
        const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return {
          text: el.textContent?.trim() ?? "",
          zIndex: Number.parseInt(getComputedStyle(el).zIndex || "0", 10) || 0,
          hitSelf: top ? el === top || el.contains(top) : false,
        };
      }),
    );
    const highlightedTexts = ["wasAssociatedWith", "hadMember", "used"];
    for (const labelText of highlightedTexts) {
      const matches = hitChecks.filter((c) => c.text === labelText);
      expect(matches.length).toBeGreaterThan(0);
      for (const m of matches) {
        expect(m.zIndex).toBeGreaterThanOrEqual(20);
        expect(m.hitSelf).toBe(true);
      }
    }

    // No `used` edge label should overlap Issue #3's bounding box (route stayed on ELK path).
    const issue3Box = await issue3Node.boundingBox();
    expect(issue3Box).not.toBeNull();
    const usedLabels = labelButtons.filter({ hasText: /^used$/ });
    const usedCount = await usedLabels.count();
    expect(usedCount).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < usedCount; i++) {
      const b = await usedLabels.nth(i).boundingBox();
      if (!b) continue;
      const overlapsIssue3 = !(
        b.x + b.width <= issue3Box!.x ||
        b.x >= issue3Box!.x + issue3Box!.width ||
        b.y + b.height <= issue3Box!.y ||
        b.y >= issue3Box!.y + issue3Box!.height
      );
      expect(overlapsIssue3).toBe(false);
    }

    // Selecting an edge label directly keeps its SVG at <= 2 and label at 30.
    const firstUsed = usedLabels.first();
    await firstUsed.click();
    await expect(page.getByRole("complementary", { name: "Edge inspector" })).toBeVisible();
    const selectedZIndices = await page
      .locator(".react-flow__edges svg")
      .evaluateAll((els) => els.map((el) => Number.parseInt(getComputedStyle(el).zIndex || "0", 10) || 0));
    for (const z of selectedZIndices) {
      expect(z).toBeLessThanOrEqual(2);
    }
    const selectedLabelZ = await firstUsed.evaluate(
      (el) => Number.parseInt(getComputedStyle(el).zIndex || "0", 10) || 0,
    );
    expect(selectedLabelZ).toBe(30);

    // Real drag (> 8px screen distance) still moves the node, persists after blur, and updates the edge path.
    const reqEdgePath = page
      .locator('.react-flow__edge[aria-label*="activity:commit:c3c4d52"][aria-label*="entity:req:REQ-001"] path.react-flow__edge-path')
      .first();
    const pathBeforeDrag = await reqEdgePath.getAttribute("d");
    expect(pathBeforeDrag).toBeTruthy();

    const beforeDragBox = await commitNode.boundingBox();
    expect(beforeDragBox).not.toBeNull();
    const dragStartX = beforeDragBox!.x + beforeDragBox!.width / 2;
    const dragStartY = beforeDragBox!.y + beforeDragBox!.height / 2;
    await page.mouse.move(dragStartX, dragStartY);
    await page.mouse.down();
    await page.mouse.move(dragStartX + 40, dragStartY - 30, { steps: 6 });
    await page.mouse.up();

    const afterDragBox = await commitNode.boundingBox();
    expect(afterDragBox).not.toBeNull();
    expect(Math.hypot(afterDragBox!.x - beforeDragBox!.x, afterDragBox!.y - beforeDragBox!.y)).toBeGreaterThan(20);

    // Clicking empty pane preserves the dragged position and switches the edge to smooth-step routing.
    await page.locator(".react-flow__pane").click({ position: { x: 40, y: 40 } });
    await expect(page.getByRole("complementary", { name: "Inspector empty state" })).toBeVisible();
    const afterBlurBox = await commitNode.boundingBox();
    expect(afterBlurBox).not.toBeNull();
    expect(Math.abs(afterBlurBox!.x - afterDragBox!.x)).toBeLessThan(2);
    expect(Math.abs(afterBlurBox!.y - afterDragBox!.y)).toBeLessThan(2);

    const pathAfterDrag = await reqEdgePath.getAttribute("d");
    expect(pathAfterDrag).toBeTruthy();
    expect(pathAfterDrag).not.toBe(pathBeforeDrag);
  });
});
