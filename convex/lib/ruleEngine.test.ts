import { describe, expect, it } from "vitest";
import { buildDefaultGovernanceRules } from "./defaultRules";
import { buildPyLedgerShowcaseSeed } from "./pyledgerSeed";
import { evaluateGovernanceRules } from "./ruleEngine";

describe("5-Block Declarative Governance Rule Engine (REQ-003)", () => {
  const seed = buildPyLedgerShowcaseSeed();
  const defaultRules = buildDefaultGovernanceRules();

  it("produces exact expected findings across PyLedger v1.0.0 (0), v1.0.1 (4), and v1.1.0-rc1 (2)", () => {
    const result = evaluateGovernanceRules(seed, defaultRules);

    const byRelease = Object.fromEntries(
      result.releaseSummaries.map((r) => [r.version, { count: r.findingCount, status: r.status }]),
    );
    expect(byRelease).toEqual({
      "v1.0.0": { count: 0, status: "pass" },
      "v1.0.1": { count: 4, status: "fail" },
      "v1.1.0-rc1": { count: 2, status: "fail" },
    });

    expect(result.findings).toHaveLength(6);
    const pairs = result.findings.map((f) => `${f.ruleCode}@${f.nodeId}`).sort();
    expect(pairs).toEqual([
      "GOV-001@activity:commit:c3hot99",
      "GOV-002@entity:req:REQ-004",
      "GOV-004@entity:pr:11",
      "GOV-004@entity:pr:12",
      "GOV-005@activity:deploy:DEP-103",
      "GOV-006@activity:deploy:DEP-103",
    ]);
  });

  it("flips AI-delegated self-review on PR #12 when followDelegation is toggled off", () => {
    const rulesWithoutDelegation = defaultRules.map((rule) =>
      rule.code === "GOV-004"
        ? {
            ...rule,
            must: [
              {
                kind: "segregation_of_duties" as const,
                params: {
                  roleA: "reviewer",
                  excludeRole: "author",
                  followDelegation: false,
                  minDistinct: 1,
                },
              },
            ],
          }
        : rule,
    );

    const result = evaluateGovernanceRules(seed, rulesWithoutDelegation);
    const gov4Nodes = result.findings
      .filter((f) => f.ruleCode === "GOV-004")
      .map((f) => f.nodeId);

    // Direct self-review on PR #11 is still caught; AI-delegated PR #12 is missed
    expect(gov4Nodes).toEqual(["entity:pr:11"]);
  });

  it("respects activityId scope on prov:actedOnBehalfOf delegations", () => {
    const scopedSeed = buildPyLedgerShowcaseSeed();
    // Scope AI delegation to an unrelated activity so PR #12 is no longer delegated to Bob
    scopedSeed.relations = scopedSeed.relations.map((rel) =>
      rel.relationType === "actedOnBehalfOf" && rel.subjectId === "agent:ai:coder"
        ? { ...rel, attributes: { activityId: "activity:commit:unrelated" } }
        : rel,
    );

    const result = evaluateGovernanceRules(scopedSeed, defaultRules);
    const gov4Nodes = result.findings
      .filter((f) => f.ruleCode === "GOV-004")
      .map((f) => f.nodeId);
    expect(gov4Nodes).toEqual(["entity:pr:11"]);
  });

  it("ignores draft and disabled rules unless includeDraft is enabled", () => {
    const stagedRules = defaultRules.map((r) => {
      if (r.code === "GOV-001") return { ...r, status: "disabled" as const };
      if (r.code === "GOV-002") return { ...r, status: "draft" as const };
      return r;
    });

    const prodEval = evaluateGovernanceRules(seed, stagedRules);
    expect(prodEval.findings.some((f) => f.ruleCode === "GOV-001")).toBe(false);
    expect(prodEval.findings.some((f) => f.ruleCode === "GOV-002")).toBe(false);

    const previewEval = evaluateGovernanceRules(seed, stagedRules, { includeDraft: true });
    expect(previewEval.findings.some((f) => f.ruleCode === "GOV-001")).toBe(false);
    expect(previewEval.findings.some((f) => f.ruleCode === "GOV-002")).toBe(true);
  });

  it("triggers GOV-003 when an implemented requirement lacks test commits", () => {
    const modifiedSeed = buildPyLedgerShowcaseSeed();
    modifiedSeed.activities = modifiedSeed.activities.map((a) =>
      a.nodeId === "activity:commit:d4e5f61"
        ? { ...a, attributes: { ...a.attributes, categories: ["code"] } }
        : a,
    );

    const result = evaluateGovernanceRules(modifiedSeed, defaultRules);
    const gov3 = result.findings.filter((f) => f.ruleCode === "GOV-003");
    expect(gov3.map((f) => f.nodeId)).toEqual(["entity:req:REQ-003"]);
  });

  it("computes end-to-end Requirements Traceability rows matching compliance findings", () => {
    const result = evaluateGovernanceRules(seed, defaultRules);
    const byCode = Object.fromEntries(result.requirementTraces.map((row) => [row.code, row]));

    expect(byCode["REQ-001"]?.compliant).toBe(false); // linked to self-reviewed PR #11
    expect(byCode["REQ-001"]?.findingCodes).toEqual(["GOV-004"]);

    expect(byCode["REQ-002"]?.compliant).toBe(true);
    expect(byCode["REQ-002"]?.codeCommitIds).toContain("activity:commit:c2b3c41");
    expect(byCode["REQ-002"]?.testCommitIds).toContain("activity:commit:c2b3c41");

    expect(byCode["REQ-003"]?.compliant).toBe(false); // linked to AI self-reviewed PR #12
    expect(byCode["REQ-003"]?.findingCodes).toEqual(["GOV-004"]);

    expect(byCode["REQ-004"]?.compliant).toBe(false); // unimplemented
    expect(byCode["REQ-004"]?.findingCodes).toEqual(["GOV-002"]);
  });
});
