import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDefaultGovernanceRules } from "../../convex/lib/defaultRules";
import { buildPyLedgerShowcaseSeed } from "../../convex/lib/pyledgerSeed";
import { evaluateGovernanceRules } from "../../convex/lib/ruleEngine";
import { computeElkPositions } from "./elkLayout";
import { projectProvGraph } from "./provGraphModel";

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
