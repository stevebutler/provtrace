import { describe, expect, it } from "vitest";
import { buildDefaultGovernanceRules } from "./defaultRules";
import {
  formatRevisionSummary,
  MAX_CHANGE_NOTE_LENGTH,
  MAX_FILTER_FIELD_LENGTH,
  MAX_FILTER_IN_ITEMS,
  MAX_FILTER_STRING_VALUE_LENGTH,
  MAX_MUST_CHECKS,
  MAX_REVISION_SUMMARY_LENGTH,
  MAX_ROLE_LENGTH,
  MAX_RULE_CATEGORY_LENGTH,
  MAX_RULE_CODE_LENGTH,
  MAX_RULE_DESCRIPTION_LENGTH,
  MAX_RULE_NAME_LENGTH,
  MAX_RULES_PER_WORKSPACE,
  MAX_WHERE_FILTERS,
  validateChangeNote,
  validateRulePayload,
  validateWorkspaceRuleCount,
} from "./ruleValidation";

function baseRule() {
  const first = buildDefaultGovernanceRules()[0];
  return {
    code: first.code,
    name: first.name,
    category: first.category,
    description: first.description,
    severity: first.severity,
    status: first.status,
    target: first.target,
    where: first.where.map((f) => ({ ...f })),
    matchMode: first.matchMode,
    must: first.must.map((c) => ({ kind: c.kind, params: { ...c.params } })),
  };
}

describe("Rule Validation & Revision Summary (REQ-011, REQ-012)", () => {
  it("accepts all six built-in default governance rules", () => {
    for (const rule of buildDefaultGovernanceRules()) {
      const res = validateRulePayload(rule);
      expect(res.ok, `${rule.code} should be valid`).toBe(true);
    }
  });

  it("normalizes rule code and trims text fields and changeNote", () => {
    const res = validateRulePayload({
      ...baseRule(),
      code: "  gov-099  ",
      name: "  Custom Rule  ",
      category: "  Quality  ",
      description: "  Checks traceability.  ",
      changeNote: "  Initial rule draft  ",
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.code).toBe("GOV-099");
    expect(res.value.name).toBe("Custom Rule");
    expect(res.value.category).toBe("Quality");
    expect(res.value.description).toBe("Checks traceability.");
    expect(res.value.changeNote).toBe("Initial rule draft");
  });

  it("rejects invalid rule codes, empty/overlong metadata, bad targets, and empty must", () => {
    expect(validateRulePayload({ ...baseRule(), code: "1BAD" }).ok).toBe(false);
    expect(validateRulePayload({ ...baseRule(), code: "bad_code!" }).ok).toBe(false);
    expect(validateRulePayload({ ...baseRule(), name: "   " }).ok).toBe(false);
    expect(
      validateRulePayload({ ...baseRule(), name: "a".repeat(MAX_RULE_NAME_LENGTH + 1) }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        category: "a".repeat(MAX_RULE_CATEGORY_LENGTH + 1),
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        description: "a".repeat(MAX_RULE_DESCRIPTION_LENGTH + 1),
      }).ok,
    ).toBe(false);
    expect(validateRulePayload({ ...baseRule(), target: "UnknownNode" }).ok).toBe(false);
    expect(validateRulePayload({ ...baseRule(), target: "Person" }).ok).toBe(false);
    expect(validateRulePayload({ ...baseRule(), target: "SoftwareAgent" }).ok).toBe(false);
    expect(validateRulePayload({ ...baseRule(), must: [] }).ok).toBe(false);
    expect(validateChangeNote("a".repeat(MAX_CHANGE_NOTE_LENGTH + 1)).ok).toBe(false);
    expect(validateChangeNote("   ")).toEqual({ ok: true, value: undefined });
  });

  it("accepts exact-limit passing boundaries", () => {
    const exactFilters = Array.from({ length: MAX_WHERE_FILTERS }, (_, i) => ({
      field: `f${i}`,
      op: "eq" as const,
      value: true,
    }));
    const exactChecks = Array.from({ length: MAX_MUST_CHECKS }, () => ({
      kind: "direct_relation" as const,
      params: { relation: "used", direction: "outgoing", minCount: 1 },
    }));

    expect(
      validateRulePayload({
        ...baseRule(),
        code: "AB",
        where: exactFilters,
        must: exactChecks,
        changeNote: "c".repeat(MAX_CHANGE_NOTE_LENGTH),
      }).ok,
    ).toBe(true);
    expect(
      validateRulePayload({
        ...baseRule(),
        code: `G${"0".repeat(MAX_RULE_CODE_LENGTH - 1)}`,
      }).ok,
    ).toBe(true);
  });

  it("strips unknown extra params keys and trims direct_relation role", () => {
    const res = validateRulePayload({
      ...baseRule(),
      must: [
        {
          kind: "direct_relation",
          params: {
            relation: "used",
            direction: "outgoing",
            role: "  author  ",
            minCount: 1,
            unexpectedBlob: { huge: "payload" },
          },
        },
        {
          kind: "segregation_of_duties",
          params: {
            roleA: "  reviewer  ",
            excludeRole: "  author  ",
            extraKey: "should-be-dropped",
          },
        },
      ],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.must[0].params).toEqual({
      relation: "used",
      direction: "outgoing",
      role: "author",
      minCount: 1,
    });
    expect(res.value.must[1].params).toEqual({
      roleA: "reviewer",
      excludeRole: "author",
    });
  });

  it("validates top-level where filter field, op, and value bounds", () => {
    expect(
      validateRulePayload({
        ...baseRule(),
        where: [{ field: "  ", op: "eq", value: true }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        where: [{ field: "a".repeat(MAX_FILTER_FIELD_LENGTH + 1), op: "eq", value: true }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        where: [{ field: "state", op: "regex" as "eq", value: "open" }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        where: [{ field: "state", op: "eq", value: undefined }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        where: [
          {
            field: "state",
            op: "eq",
            value: "x".repeat(MAX_FILTER_STRING_VALUE_LENGTH + 1),
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        where: [{ field: "state", op: "eq", value: { nested: true } }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        where: [
          {
            field: "state",
            op: "in",
            value: Array.from({ length: MAX_FILTER_IN_ITEMS + 1 }, (_, i) => `v${i}`),
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        where: [{ field: "state", op: "in", value: ["open", "merged"] }],
      }).ok,
    ).toBe(true);
  });

  it("enforces max 8 where clauses, max 8 must clauses, and max 30 workspace rules", () => {
    const nineFilters = Array.from({ length: MAX_WHERE_FILTERS + 1 }, (_, i) => ({
      field: `f${i}`,
      op: "eq" as const,
      value: true,
    }));
    expect(validateRulePayload({ ...baseRule(), where: nineFilters }).ok).toBe(false);

    const nineChecks = Array.from({ length: MAX_MUST_CHECKS + 1 }, () => ({
      kind: "direct_relation" as const,
      params: { relation: "used", direction: "outgoing", minCount: 1 },
    }));
    expect(validateRulePayload({ ...baseRule(), must: nineChecks }).ok).toBe(false);

    expect(validateWorkspaceRuleCount(MAX_RULES_PER_WORKSPACE - 1).ok).toBe(true);
    expect(validateWorkspaceRuleCount(MAX_RULES_PER_WORKSPACE).ok).toBe(false);
  });

  it("validates per-check-kind params including negative and boundary cases", () => {
    // direct_relation
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [{ kind: "direct_relation", params: { relation: "madeUp" } }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [{ kind: "direct_relation", params: { relation: "used", direction: "both" } }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [{ kind: "direct_relation", params: { relation: "used", role: "   " } }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "direct_relation",
            params: { relation: "used", role: "r".repeat(MAX_ROLE_LENGTH + 1) },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [{ kind: "direct_relation", params: { relation: "used", minCount: -1 } }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [{ kind: "direct_relation", params: { relation: "used", maxCount: 1.5 } }],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "direct_relation",
            params: { relation: "used", minCount: 3, maxCount: 2 },
          },
        ],
      }).ok,
    ).toBe(false);

    // lineage_reaches
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "lineage_reaches",
            params: { direction: "sideways", targetTypes: ["CommitActivity"] },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "lineage_reaches",
            params: { direction: "upstream", targetTypes: [] },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "lineage_reaches",
            params: {
              direction: "downstream",
              targetTypes: ["CommitActivity"],
              where: [{ field: "state", op: "in", value: "not-an-array" }],
            },
          },
        ],
      }).ok,
    ).toBe(false);

    // segregation_of_duties
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "segregation_of_duties",
            params: { roleA: "  ", excludeRole: "author" },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "segregation_of_duties",
            params: { roleA: "reviewer", excludeRole: "author", minDistinct: 1.5 },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "segregation_of_duties",
            params: { roleA: "reviewer", excludeRole: "author", minDistinct: 0 },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "segregation_of_duties",
            params: {
              roleA: "reviewer",
              excludeRole: "author",
              followDelegation: "yes",
            },
          },
        ],
      }).ok,
    ).toBe(false);

    // actor_role_required
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "actor_role_required",
            params: { activityType: "NotAnActivity", requiredRole: "QA" },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "actor_role_required",
            params: {
              activityType: "ReleaseApproval",
              requiredRole: "QA",
              mustPrecedeTarget: "yes",
            },
          },
        ],
      }).ok,
    ).toBe(false);

    // temporal_order
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "temporal_order",
            params: { upstreamType: "NotAnActivity" },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "temporal_order",
            params: {
              upstreamType: "FormalVerification",
              where: [{ field: "result", op: "bad", value: "pass" }],
            },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "temporal_order",
            params: {
              upstreamType: "FormalVerification",
              relation: "invalid_order",
            },
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateRulePayload({
        ...baseRule(),
        must: [
          {
            kind: "temporal_order",
            params: {
              upstreamType: "FormalVerification",
              relation: "ended_before_target_started",
            },
          },
        ],
      }).ok,
    ).toBe(true);
  });

  it("formats bounded present-tense RuleRevision summaries for all actions", () => {
    expect(
      formatRevisionSummary({
        action: "created",
        ruleCode: "GOV-007",
        version: 1,
        detail: "draft, medium severity",
        changeNote: "Initial draft",
      }),
    ).toBe("Created GOV-007 (v1): draft, medium severity — Initial draft");

    expect(
      formatRevisionSummary({
        action: "updated",
        ruleCode: "GOV-004",
        version: 2,
      }),
    ).toBe("Updated GOV-004 (v2)");

    expect(
      formatRevisionSummary({
        action: "status_changed",
        ruleCode: "GOV-002",
        version: 3,
        detail: "active -> disabled",
      }),
    ).toBe("Changed status for GOV-002 (v3): active -> disabled");

    expect(
      formatRevisionSummary({
        action: "deleted",
        ruleCode: "GOV-099",
        version: 4,
      }),
    ).toBe("Deleted GOV-099 (v4)");

    const longSummary = formatRevisionSummary({
      action: "updated",
      ruleCode: "GOV-001",
      version: 5,
      changeNote: "x".repeat(MAX_REVISION_SUMMARY_LENGTH + 100),
    });
    expect(longSummary.length).toBeLessThanOrEqual(MAX_REVISION_SUMMARY_LENGTH);
    expect(longSummary.endsWith("...")).toBe(true);
  });
});
