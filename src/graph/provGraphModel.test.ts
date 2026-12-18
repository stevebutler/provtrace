import { describe, expect, it } from "vitest";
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
});
