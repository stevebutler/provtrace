import { describe, expect, it } from "vitest";
import {
  buildDefaultGovernanceRules,
  type GovernanceRuleSpec,
} from "../../convex/lib/defaultRules";
import { buildPyLedgerShowcaseSeed } from "../../convex/lib/pyledgerSeed";
import { computeRuleWhatIfPreview } from "./whatIfPreview";

function findRule(rules: ReadonlyArray<GovernanceRuleSpec>, code: string): GovernanceRuleSpec {
  const found = rules.find((rule) => rule.code === code);
  if (!found) {
    throw new Error(`Expected rule ${code} in fixture.`);
  }
  return found;
}

describe("computeRuleWhatIfPreview (REQ-010)", () => {
  const seed = buildPyLedgerShowcaseSeed();
  const defaultRules = buildDefaultGovernanceRules();

  it("reports -1 resolved on PR #12 when followDelegation is disabled on GOV-004", () => {
    const gov4 = findRule(defaultRules, "GOV-004");
    const editedGov4: GovernanceRuleSpec = {
      ...gov4,
      must: [
        {
          kind: "segregation_of_duties",
          params: {
            roleA: "reviewer",
            excludeRole: "author",
            followDelegation: false,
            minDistinct: 1,
          },
        },
      ],
    };

    const result = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: editedGov4,
      originalCode: "GOV-004",
    });

    expect(result.isValid).toBe(true);
    expect(result.validationErrors).toEqual([]);
    expect(result.simulatedAsActive).toBe(false);
    expect(result.addedFindings).toEqual([]);
    expect(result.resolvedFindings.map((f) => `${f.ruleCode}@${f.nodeId}`)).toEqual([
      "GOV-004@entity:pr:12",
    ]);
    expect(result.previewFindings.map((f) => f.nodeId)).toEqual(["entity:pr:11"]);
    expect(result.baselineFindingCount).toBe(6);
    expect(result.previewFindingCount).toBe(5);
    expect(result.ruleSummary?.findingCount).toBe(1);
    expect(result.ruleSummary?.status).toBe("active");
  });

  it("simulates an unsaved new draft rule as active and reports +N new findings", () => {
    const newDraft: GovernanceRuleSpec = {
      code: "GOV-007",
      name: "All Commits Require Issue Link",
      category: "Traceability",
      description: "Every CommitActivity must directly reference an Issue via prov:used.",
      severity: "high",
      status: "draft",
      version: 1,
      target: "CommitActivity",
      where: [],
      matchMode: "all",
      must: [
        {
          kind: "direct_relation",
          params: {
            relation: "used",
            direction: "outgoing",
            targetTypes: ["Issue"],
            minCount: 1,
          },
        },
      ],
    };

    const result = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: newDraft,
      originalCode: null,
    });

    expect(result.isValid).toBe(true);
    expect(result.simulatedAsActive).toBe(true);
    expect(result.resolvedFindings).toEqual([]);
    expect(result.addedFindings.length).toBeGreaterThan(0);
    expect(result.ruleSummary).not.toBeNull();
    expect(result.ruleSummary?.status).toBe("draft");
    expect(result.addedFindings).toHaveLength(result.ruleSummary?.findingCount ?? -1);
    expect(result.previewFindings).toHaveLength(result.addedFindings.length);
    expect(result.ruleSummary?.matchedCount).toBe(
      (result.ruleSummary?.passedCount ?? 0) + (result.ruleSummary?.findingCount ?? 0),
    );
    expect(result.previewFindingCount).toBe(
      result.baselineFindingCount + result.addedFindings.length,
    );
  });

  it("reports all baseline findings as resolved when an active rule is disabled", () => {
    const gov4 = findRule(defaultRules, "GOV-004");
    const disabledGov4: GovernanceRuleSpec = {
      ...gov4,
      status: "disabled",
    };

    const result = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: disabledGov4,
      originalCode: "GOV-004",
    });

    expect(result.isValid).toBe(true);
    expect(result.simulatedAsActive).toBe(false);
    expect(result.ruleSummary).toMatchObject({
      code: "GOV-004",
      status: "disabled",
      matchedCount: 0,
      passedCount: 0,
      findingCount: 0,
    });
    expect(result.previewFindings).toEqual([]);
    expect(result.addedFindings).toEqual([]);
    expect(result.resolvedFindings.map((f) => f.nodeId).sort()).toEqual([
      "entity:pr:11",
      "entity:pr:12",
    ]);
    expect(result.baselineFindingCount).toBe(6);
    expect(result.previewFindingCount).toBe(4);
  });

  it("avoids false delta noise when renaming an unchanged active rule", () => {
    const gov4 = findRule(defaultRules, "GOV-004");
    const renamedGov4: GovernanceRuleSpec = {
      ...gov4,
      code: "GOV-004A",
    };

    const result = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: renamedGov4,
      originalCode: "GOV-004",
    });

    expect(result.isValid).toBe(true);
    expect(result.addedFindings).toEqual([]);
    expect(result.resolvedFindings).toEqual([]);
    expect(result.previewFindings).toHaveLength(2);
    expect(result.previewFindings.every((f) => f.ruleCode === "GOV-004A")).toBe(true);
    expect(result.baselineFindingCount).toBe(6);
    expect(result.previewFindingCount).toBe(6);
  });

  it("tracks only the behavioral diff when renaming and relaxing a rule together", () => {
    const gov4 = findRule(defaultRules, "GOV-004");
    const renamedRelaxed: GovernanceRuleSpec = {
      ...gov4,
      code: "GOV-004A",
      must: [
        {
          kind: "segregation_of_duties",
          params: {
            roleA: "reviewer",
            excludeRole: "author",
            followDelegation: false,
            minDistinct: 1,
          },
        },
      ],
    };

    const result = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: renamedRelaxed,
      originalCode: "GOV-004",
    });

    expect(result.isValid).toBe(true);
    expect(result.addedFindings).toEqual([]);
    expect(result.resolvedFindings.map((f) => `${f.ruleCode}@${f.nodeId}`)).toEqual([
      "GOV-004@entity:pr:12",
    ]);
    expect(result.previewFindings.map((f) => `${f.ruleCode}@${f.nodeId}`)).toEqual([
      "GOV-004A@entity:pr:11",
    ]);
  });

  it("excludes unrelated persisted draft rules when previewing another rule", () => {
    const unrelatedDraft: GovernanceRuleSpec = {
      code: "GOV-099",
      name: "Unrelated Strict Draft",
      category: "Traceability",
      description: "Would fail every Requirement if accidentally evaluated.",
      severity: "high",
      status: "draft",
      version: 1,
      target: "Requirement",
      where: [],
      matchMode: "all",
      must: [
        {
          kind: "direct_relation",
          params: {
            relation: "used",
            direction: "outgoing",
            targetTypes: ["DeploymentActivity"],
            minCount: 1,
          },
        },
      ],
    };
    const gov4 = findRule(defaultRules, "GOV-004");

    const result = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: [...defaultRules, unrelatedDraft],
      draftRule: gov4,
      originalCode: "GOV-004",
    });

    expect(result.isValid).toBe(true);
    expect(result.addedFindings).toEqual([]);
    expect(result.resolvedFindings).toEqual([]);
    expect(result.baselineFindingCount).toBe(6);
    expect(result.previewFindingCount).toBe(6);
  });

  it("rejects duplicate rule codes on rename or unsaved new rule creation", () => {
    const gov4 = findRule(defaultRules, "GOV-004");

    const renameCollision = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: { ...gov4, code: "GOV-001" },
      originalCode: "GOV-004",
    });
    expect(renameCollision.isValid).toBe(false);
    expect(renameCollision.validationErrors[0]).toContain("GOV-001");
    expect(renameCollision.ruleSummary).toBeNull();
    expect(renameCollision.baselineFindingCount).toBe(6);

    const newCollision = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: { ...gov4, code: "GOV-001", status: "draft" },
      originalCode: null,
    });
    expect(newCollision.isValid).toBe(false);
    expect(newCollision.validationErrors[0]).toContain("GOV-001");
    expect(newCollision.baselineFindingCount).toBe(6);
  });

  it("returns validation errors without throwing for incomplete or invalid drafts", () => {
    const gov4 = findRule(defaultRules, "GOV-004");

    const noChecks = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: { ...gov4, must: [] },
      originalCode: "GOV-004",
    });
    expect(noChecks.isValid).toBe(false);
    expect(noChecks.validationErrors.length).toBeGreaterThan(0);
    expect(noChecks.ruleSummary).toBeNull();
    expect(noChecks.previewFindings).toEqual([]);
    expect(noChecks.addedFindings).toEqual([]);
    expect(noChecks.resolvedFindings).toEqual([]);
    expect(noChecks.baselineFindingCount).toBe(6);
    expect(noChecks.previewFindingCount).toBe(6);

    const emptyTarget = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: { ...gov4, target: "" },
      originalCode: "GOV-004",
    });
    expect(emptyTarget.isValid).toBe(false);
    expect(emptyTarget.validationErrors.length).toBeGreaterThan(0);
  });

  it("handles omitted originalCode fallback, whitespace/case normalization, and rename+disable", () => {
    const gov4 = findRule(defaultRules, "GOV-004");

    const omittedExisting = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: {
        ...gov4,
        must: [
          {
            kind: "segregation_of_duties",
            params: {
              roleA: "reviewer",
              excludeRole: "author",
              followDelegation: false,
              minDistinct: 1,
            },
          },
        ],
      },
    });
    expect(omittedExisting.isValid).toBe(true);
    expect(omittedExisting.resolvedFindings.map((f) => f.nodeId)).toEqual(["entity:pr:12"]);

    const normalizedRename = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: { ...gov4, code: " gov-004a " },
      originalCode: " gov-004 ",
    });
    expect(normalizedRename.isValid).toBe(true);
    expect(normalizedRename.addedFindings).toEqual([]);
    expect(normalizedRename.resolvedFindings).toEqual([]);
    expect(normalizedRename.previewFindings.every((f) => f.ruleCode === "GOV-004A")).toBe(true);

    const renameDisabled = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: { ...gov4, code: "GOV-004A", status: "disabled" },
      originalCode: "GOV-004",
    });
    expect(renameDisabled.isValid).toBe(true);
    expect(renameDisabled.addedFindings).toEqual([]);
    expect(renameDisabled.resolvedFindings.map((f) => f.nodeId).sort()).toEqual([
      "entity:pr:11",
      "entity:pr:12",
    ]);
  });

  it("simulates an existing persisted draft rule and never mutates caller inputs", () => {
    const persistedDraft: GovernanceRuleSpec = {
      code: "GOV-007",
      name: "Persisted Strict Draft",
      category: "Traceability",
      description: "Every CommitActivity must directly reference an Issue via prov:used.",
      severity: "high",
      status: "draft",
      version: 1,
      target: "CommitActivity",
      where: [],
      matchMode: "all",
      must: [
        {
          kind: "direct_relation",
          params: {
            relation: "used",
            direction: "outgoing",
            targetTypes: ["Issue"],
            minCount: 1,
          },
        },
      ],
    };
    const rulesWithDraft = [...defaultRules, persistedDraft];
    const beforeRules = JSON.stringify(rulesWithDraft);
    const beforeDraft = JSON.stringify(persistedDraft);

    const result = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: rulesWithDraft,
      draftRule: persistedDraft,
      originalCode: "GOV-007",
    });

    expect(result.isValid).toBe(true);
    expect(result.simulatedAsActive).toBe(true);
    expect(result.resolvedFindings).toEqual([]);
    expect(result.addedFindings.length).toBeGreaterThan(0);
    expect(result.previewFindingCount).toBe(
      result.baselineFindingCount + result.addedFindings.length,
    );
    expect(JSON.stringify(rulesWithDraft)).toBe(beforeRules);
    expect(JSON.stringify(persistedDraft)).toBe(beforeDraft);

    const unknownOrigCollision = computeRuleWhatIfPreview({
      graph: seed,
      persistedRules: defaultRules,
      draftRule: { ...persistedDraft, code: "GOV-001" },
      originalCode: "GOV-999",
    });
    expect(unknownOrigCollision.isValid).toBe(false);
    expect(unknownOrigCollision.validationErrors[0]).toContain("GOV-001");
  });
});
