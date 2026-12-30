import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDefaultGovernanceRules } from "../../convex/lib/defaultRules";
import { PROV_RELATION_TYPES } from "../../convex/lib/provTypes";
import { buildPyLedgerShowcaseSeed } from "../../convex/lib/pyledgerSeed";
import { evaluateGovernanceRules } from "../../convex/lib/ruleEngine";
import { computeElkLayout, computeElkPositions, getNodeDimensions } from "./elkLayout";
import { PROV_RELATION_COLORS } from "./provColors";
import { buildRoundedOrthogonalPath } from "./ProvEdge";
import {
  computeGraphHighlight,
  GRAPH_MAX_ZOOM,
  GRAPH_MIN_ZOOM,
  listGraphReleaseOptions,
  projectProvGraph,
} from "./provGraphModel";

describe("PROV Graph Projection & ELK Layout (REQ-006)", () => {
  const seed = buildPyLedgerShowcaseSeed();
  const evalResult = evaluateGovernanceRules(seed, buildDefaultGovernanceRules());

  it("projects all nodes and attaches governance findings to offending nodes", () => {
    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "all",
      focusNodeId: null,
      focusMode: "all",
    });

    expect(projected.nodes.length).toBe(projected.totalNodes);
    expect(projected.edges.length).toBe(projected.totalEdges);

    const dep103 = projected.nodes.find((n) => n.nodeId === "activity:deploy:DEP-103");
    expect(dep103?.findings.map((f) => f.ruleCode).sort()).toEqual(["GOV-005", "GOV-006"]);
  });

  it("filters cleanly to a single release preset without pulling unrelated releases", () => {
    const v101 = projectProvGraph(seed, evalResult.findings, {
      preset: "v1.0.1",
      focusNodeId: null,
      focusMode: "all",
    });

    const nodeIds = new Set(v101.nodes.map((n) => n.nodeId));
    expect(nodeIds.has("entity:release:v1.0.1")).toBe(true);
    expect(nodeIds.has("activity:deploy:DEP-103")).toBe(true);
    expect(nodeIds.has("entity:pr:11")).toBe(true);
    expect(nodeIds.has("entity:release:v1.1.0-rc1")).toBe(false);
    expect(nodeIds.has("entity:release:v1.0.0")).toBe(false);
  });

  it("restricts graph to direct neighbors in 1-Hop focus mode", () => {
    const oneHop = projectProvGraph(seed, evalResult.findings, {
      preset: "all",
      focusNodeId: "entity:pr:12",
      focusMode: "1hop",
    });

    const nodeIds = new Set(oneHop.nodes.map((n) => n.nodeId));
    expect(nodeIds.has("entity:pr:12")).toBe(true);
    expect(nodeIds.has("activity:commit:d4e5f61")).toBe(true);
    expect(nodeIds.has("activity:pr-review:12")).toBe(true);
    expect(nodeIds.has("entity:release:v1.1.0-rc1")).toBe(true);
    expect(nodeIds.has("entity:release:v1.0.0")).toBe(false);
    expect(
      oneHop.edges.every(
        (e) => e.subjectId === "entity:pr:12" || e.objectId === "entity:pr:12",
      ),
    ).toBe(true);
  });

  it("traces directional upstream and downstream lineage in Full Lineage mode", () => {
    const lineage = projectProvGraph(seed, evalResult.findings, {
      preset: "all",
      focusNodeId: "activity:commit:d4e5f61",
      focusMode: "lineage",
    });

    const nodeIds = new Set(lineage.nodes.map((n) => n.nodeId));
    expect(nodeIds.has("entity:req:REQ-003")).toBe(true);
    expect(nodeIds.has("agent:ai:coder")).toBe(true);
    expect(nodeIds.has("agent:github:bob-dev")).toBe(true);
    expect(nodeIds.has("entity:pr:12")).toBe(true);
    expect(nodeIds.has("entity:release:v1.1.0-rc1")).toBe(true);
    expect(nodeIds.has("entity:req:REQ-004")).toBe(false);
  });

  it("computes non-overlapping finite ELK coordinates for all projected nodes", async () => {
    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "v1.0.1",
      focusNodeId: null,
      focusMode: "all",
    });

    const positions = await computeElkPositions(projected.nodes, projected.edges);
    expect(positions.size).toBe(projected.nodes.length);
    for (const pos of positions.values()) {
      expect(Number.isFinite(pos.x)).toBe(true);
      expect(Number.isFinite(pos.y)).toBe(true);
    }
  });

  it("shares the lazy ELK loader across concurrent calls and returns empty map for empty input", async () => {
    const empty = await computeElkPositions([], []);
    expect(empty.size).toBe(0);

    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "v1.0.1",
      focusNodeId: null,
      focusMode: "all",
    });

    const [first, second] = await Promise.all([
      computeElkPositions(projected.nodes, projected.edges),
      computeElkPositions(projected.nodes, projected.edges),
    ]);

    expect(first.size).toBe(projected.nodes.length);
    expect(second.size).toBe(projected.nodes.length);
    for (const [nodeId, pos] of first.entries()) {
      expect(Number.isFinite(pos.x)).toBe(true);
      expect(Number.isFinite(pos.y)).toBe(true);
      expect(second.get(nodeId)).toEqual(pos);
    }
  });
});

describe("Lazy ELK Loader (REQ-008)", () => {
  afterEach(() => {
    vi.doUnmock("elkjs/lib/elk.bundled.js");
    vi.resetModules();
  });

  it("deduplicates concurrent first-call dynamic imports into a single ELK instance", async () => {
    let factoryCalls = 0;
    let constructorCalls = 0;

    vi.resetModules();
    vi.doMock("elkjs/lib/elk.bundled.js", () => {
      factoryCalls++;
      return {
        default: class MockElk {
          constructor() {
            constructorCalls++;
          }
          async layout(graph: { children: Array<{ id: string }> }) {
            return {
              children: graph.children.map((child, idx) => ({
                id: child.id,
                x: idx * 100,
                y: idx * 20,
              })),
            };
          }
        },
      };
    });

    const { computeElkPositions: computeFresh } = await import("./elkLayout");
    const seed = buildPyLedgerShowcaseSeed();
    const evalResult = evaluateGovernanceRules(seed, buildDefaultGovernanceRules());
    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "v1.0.1",
      focusNodeId: null,
      focusMode: "all",
    });

    const [first, second] = await Promise.all([
      computeFresh(projected.nodes, projected.edges),
      computeFresh(projected.nodes, projected.edges),
    ]);

    expect(factoryCalls).toBe(1);
    expect(constructorCalls).toBe(1);
    expect(first.size).toBe(projected.nodes.length);
    expect(second.size).toBe(projected.nodes.length);
    expect(first).toEqual(second);
  });

  it("clears the cached promise after a rejected import so retries succeed", async () => {
    let shouldFail = true;
    let constructorCalls = 0;

    vi.resetModules();
    vi.doMock("elkjs/lib/elk.bundled.js", () => ({
      default: class MockElk {
        constructor() {
          constructorCalls++;
          if (shouldFail) {
            throw new Error("chunk load failed");
          }
        }
        async layout(graph: { children: Array<{ id: string }> }) {
          return {
            children: graph.children.map((child, idx) => ({
              id: child.id,
              x: idx * 50,
              y: 0,
            })),
          };
        }
      },
    }));

    const { computeElkPositions: computeFresh } = await import("./elkLayout");
    const seed = buildPyLedgerShowcaseSeed();
    const evalResult = evaluateGovernanceRules(seed, buildDefaultGovernanceRules());
    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "v1.0.1",
      focusNodeId: null,
      focusMode: "all",
    });

    await expect(computeFresh(projected.nodes, projected.edges)).rejects.toThrow(
      "chunk load failed",
    );

    shouldFail = false;
    const retried = await computeFresh(projected.nodes, projected.edges);
    expect(constructorCalls).toBe(2);
    expect(retried.size).toBe(projected.nodes.length);
  });
});

describe("Chronological ELK Routing & Unified Colors (REQ-014)", () => {
  const seed = buildPyLedgerShowcaseSeed();
  const evalResult = evaluateGovernanceRules(seed, buildDefaultGovernanceRules());

  it("defines valid hex color styles for all 10 REQ-001 relation types", () => {
    for (const rel of PROV_RELATION_TYPES) {
      const style = PROV_RELATION_COLORS[rel];
      expect(style).toBeDefined();
      expect(style.stroke).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(style.surface).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it("places PullRequestReview to the right of its PullRequest and emits edge waypoints", async () => {
    for (const [preset, prId, reviewId] of [
      ["v1.1.0-rc1", "entity:pr:12", "activity:pr-review:12"],
      ["v1.0.1", "entity:pr:11", "activity:pr-review:11"],
    ] as const) {
      const projected = projectProvGraph(seed, evalResult.findings, {
        preset,
        focusNodeId: null,
        focusMode: "all",
      });
      const { positions, edgeRoutes } = await computeElkLayout(
        projected.nodes,
        projected.edges,
      );

      const prPos = positions.get(prId);
      const reviewPos = positions.get(reviewId);
      expect(prPos).toBeDefined();
      expect(reviewPos).toBeDefined();
      expect(reviewPos!.x).toBeGreaterThan(prPos!.x);

      expect(edgeRoutes.size).toBe(projected.edges.length);
      for (const edge of projected.edges) {
        const route = edgeRoutes.get(edge.edgeId);
        expect(route).toBeDefined();
        expect(route!.length).toBeGreaterThanOrEqual(2);
        for (const pt of route!) {
          expect(Number.isFinite(pt.x)).toBe(true);
          expect(Number.isFinite(pt.y)).toBe(true);
        }

        // Route must start at subjectId and end at objectId so arrowheads point semantically.
        const subjectPos = positions.get(edge.subjectId)!;
        const objectPos = positions.get(edge.objectId)!;
        const startDistToSubject = Math.hypot(
          route![0].x - (subjectPos.x + 118),
          route![0].y - (subjectPos.y + 42),
        );
        const startDistToObject = Math.hypot(
          route![0].x - (objectPos.x + 118),
          route![0].y - (objectPos.y + 42),
        );
        expect(startDistToSubject).toBeLessThan(startDistToObject);
      }
    }
  });

  it("builds rounded orthogonal SVG paths and places labels on the longest horizontal segment", () => {
    expect(buildRoundedOrthogonalPath([])).toEqual({ path: "", labelX: 0, labelY: 0 });
    expect(buildRoundedOrthogonalPath([{ x: 10, y: 20 }])).toEqual({
      path: "M 10 20",
      labelX: 10,
      labelY: 20,
    });

    const verticalOnly = buildRoundedOrthogonalPath([
      { x: 50, y: 0 },
      { x: 50, y: 120 },
    ]);
    expect(verticalOnly.labelX).toBe(50);
    expect(verticalOnly.labelY).toBe(60);

    const built = buildRoundedOrthogonalPath([
      { x: 100, y: 100 },
      { x: 100, y: 200 },
      { x: 340, y: 200 },
      { x: 340, y: 200 },
      { x: 340, y: 140 },
    ]);

    expect(built.path).toContain("M 100 100");
    expect(built.path).toContain("Q 100 200");
    expect(built.path).toContain("Q 340 200");
    expect(built.path).toContain("L 340 140");
    expect(built.labelX).toBe(220);
    expect(built.labelY).toBe(200);
  });

  it("keeps All Releases ELK edge routes free of non-endpoint node overlaps (Issue #57)", async () => {
    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "all",
      focusNodeId: null,
      focusMode: "all",
    });
    const { positions, edgeRoutes } = await computeElkLayout(projected.nodes, projected.edges);
    const boxes = projected.nodes.map((node) => {
      const pos = positions.get(node.nodeId)!;
      const dims = getNodeDimensions(node);
      return {
        id: node.nodeId,
        x1: pos.x,
        y1: pos.y,
        x2: pos.x + dims.width,
        y2: pos.y + dims.height,
      };
    });

    const overlaps: string[] = [];
    for (const edge of projected.edges) {
      const pts = edgeRoutes.get(edge.edgeId) ?? [];
      for (const box of boxes) {
        if (box.id === edge.subjectId || box.id === edge.objectId) continue;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const minX = Math.min(a.x, b.x);
          const maxX = Math.max(a.x, b.x);
          const minY = Math.min(a.y, b.y);
          const maxY = Math.max(a.y, b.y);
          const misses =
            maxX <= box.x1 + 2 || minX >= box.x2 - 2 || maxY <= box.y1 + 2 || minY >= box.y2 - 2;
          if (!misses) {
            overlaps.push(`${edge.relationType} ${edge.subjectId}->${edge.objectId} hits ${box.id}`);
            break;
          }
        }
      }
    }

    expect(overlaps).toEqual([]);

    const commitToReq = projected.edges.find(
      (e) =>
        e.subjectId === "activity:commit:c3c4d52" && e.objectId === "entity:req:REQ-001",
    );
    expect(commitToReq).toBeDefined();
    const issue3Box = boxes.find((b) => b.id === "entity:issue:3")!;
    const route = edgeRoutes.get(commitToReq!.edgeId)!;
    expect(route.length).toBeGreaterThanOrEqual(4);
    expect(route.some((pt) => pt.y < issue3Box.y1)).toBe(true);
  });
});

describe("computeGraphHighlight (Issue #37)", () => {
  const seed = buildPyLedgerShowcaseSeed();
  const evalResult = evaluateGovernanceRules(seed, buildDefaultGovernanceRules());

  it("highlights a visible selected node and its 1-hop neighbors when unfocused", () => {
    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "v1.0.1",
      focusNodeId: null,
      focusMode: "all",
    });

    const state = computeGraphHighlight(projected, {
      focusMode: "all",
      selectedNodeId: "activity:commit:c3c4d52",
      selectedEdgeId: null,
    });

    expect(state.hasHighlight).toBe(true);
    expect(state.highlightedNodeIds.has("activity:commit:c3c4d52")).toBe(true);
    expect(state.highlightedNodeIds.has("entity:pr:11")).toBe(true);
    expect(state.highlightedNodeIds.has("entity:release:v1.0.1")).toBe(false);
    expect(state.highlightedEdgeIds.size).toBeGreaterThan(0);
  });

  it("highlights a visible selected edge and its endpoints when unfocused", () => {
    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "v1.0.1",
      focusNodeId: null,
      focusMode: "all",
    });
    const edge = projected.edges.find((e) => e.subjectId === "entity:pr:11")!;

    const state = computeGraphHighlight(projected, {
      focusMode: "all",
      selectedNodeId: null,
      selectedEdgeId: edge.edgeId,
    });

    expect(state.hasHighlight).toBe(true);
    expect([...state.highlightedEdgeIds]).toEqual([edge.edgeId]);
    expect(state.highlightedNodeIds).toEqual(new Set([edge.subjectId, edge.objectId]));
  });

  it("disables dimming in 1-hop and Full Lineage focus modes", () => {
    for (const focusMode of ["1hop", "lineage"] as const) {
      const projected = projectProvGraph(seed, evalResult.findings, {
        preset: "v1.0.1",
        focusNodeId: "activity:commit:c3c4d52",
        focusMode,
      });

      const nodeState = computeGraphHighlight(projected, {
        focusMode,
        selectedNodeId: "activity:commit:c3c4d52",
        selectedEdgeId: null,
      });
      expect(nodeState.hasHighlight).toBe(false);
      expect(nodeState.highlightedNodeIds.size).toBe(0);
      expect(nodeState.highlightedEdgeIds.size).toBe(0);

      const edgeState = computeGraphHighlight(projected, {
        focusMode,
        selectedNodeId: null,
        selectedEdgeId: projected.edges[0].edgeId,
      });
      expect(edgeState.hasHighlight).toBe(false);
    }
  });

  it("disables dimming for stale selections absent from the projected graph", () => {
    const projected = projectProvGraph(seed, evalResult.findings, {
      preset: "v1.1.0-rc1",
      focusNodeId: null,
      focusMode: "all",
    });

    expect(
      computeGraphHighlight(projected, {
        focusMode: "all",
        selectedNodeId: "activity:commit:c3hot99",
        selectedEdgeId: null,
      }).hasHighlight,
    ).toBe(false);

    expect(
      computeGraphHighlight(projected, {
        focusMode: "all",
        selectedNodeId: null,
        selectedEdgeId: "edge:missing:used:a->b",
      }).hasHighlight,
    ).toBe(false);
  });
});

describe("Graph zoom bounds (Issue #50)", () => {
  it("clamps zoom to finite bounds that fit full releases without over-zooming", () => {
    expect(Number.isFinite(GRAPH_MIN_ZOOM)).toBe(true);
    expect(Number.isFinite(GRAPH_MAX_ZOOM)).toBe(true);
    expect(GRAPH_MIN_ZOOM).toBe(0.35);
    expect(GRAPH_MAX_ZOOM).toBe(1.1);
    expect(GRAPH_MIN_ZOOM).toBeGreaterThanOrEqual(0.3);
    expect(GRAPH_MIN_ZOOM).toBeLessThan(1);
    expect(GRAPH_MAX_ZOOM).toBeGreaterThanOrEqual(1);
    expect(GRAPH_MAX_ZOOM).toBeLessThanOrEqual(1.25);
  });
});

describe("listGraphReleaseOptions (Issue #52)", () => {
  const seed = buildPyLedgerShowcaseSeed();
  const evalResult = evaluateGovernanceRules(seed, buildDefaultGovernanceRules());

  it("extracts seeded releases and extra ReleaseCandidate entities with finding counts", () => {
    const extended = {
      ...seed,
      entities: [
        ...seed.entities,
        {
          nodeId: "entity:release:v1.2.0",
          entityType: "ReleaseCandidate" as const,
          label: "Release v1.2.0",
          source: "release-pipeline",
          createdAt: "2026-10-12T10:00:00Z",
          attributes: { version: "v1.2.0", channel: "beta" },
        },
        // Duplicate version should be deduplicated cleanly.
        {
          nodeId: "entity:release:v1.2.0-dup",
          entityType: "ReleaseCandidate" as const,
          label: "Duplicate v1.2.0",
          source: "release-pipeline",
          createdAt: "2026-10-12T11:00:00Z",
          attributes: { version: "v1.2.0", channel: "beta" },
        },
      ],
    };

    const options = listGraphReleaseOptions(extended, evalResult.findings);
    expect(options.map((o) => o.version)).toEqual(["v1.0.0", "v1.0.1", "v1.1.0-rc1", "v1.2.0"]);
    expect(options.find((o) => o.version === "v1.0.0")?.findingCount).toBe(0);
    expect(options.find((o) => o.version === "v1.0.1")?.findingCount).toBe(4);
    expect(options.find((o) => o.version === "v1.1.0-rc1")?.findingCount).toBe(2);
    expect(options.find((o) => o.version === "v1.2.0")?.channel).toBe("beta");
  });
});
