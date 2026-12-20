import { describe, expect, it } from "vitest";
import { buildDefaultGovernanceRules } from "../../convex/lib/defaultRules";
import { RULE_CHECK_KINDS } from "../../convex/lib/provTypes";
import { validateRulePayload } from "../../convex/lib/ruleValidation";
import {
  createBlankRuleDraft,
  createDefaultCheck,
  formatFilterValueInput,
  formatRuleSentence,
  parseFilterValueInput,
} from "./ruleSentence";

describe("Rule Sentence & Builder Helpers (REQ-009)", () => {
  it("formats all six built-in rules into readable English sentences", () => {
    const defaults = buildDefaultGovernanceRules();
    const byCode = Object.fromEntries(defaults.map((r) => [r.code, formatRuleSentence(r)]));

    expect(byCode["GOV-001"]).toContain("For every CommitActivity");
    expect(byCode["GOV-001"]).toContain('categories includes "code"');
    expect(byCode["GOV-001"]).toContain("prov:used");

    expect(byCode["GOV-004"]).toContain("following actedOnBehalfOf delegations");
    expect(byCode["GOV-005"]).toContain(" AND ");
    expect(byCode["GOV-005"]).toContain("ended before the target started");
    expect(byCode["GOV-006"]).toContain('role "QA"');
  });

  it("reflects followDelegation=false and matchMode=any wording accurately", () => {
    const sentence = formatRuleSentence({
      target: "PullRequest",
      where: [{ field: "state", op: "eq", value: "merged" }],
      matchMode: "any",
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
        createDefaultCheck("actor_role_required"),
      ],
    });

    expect(sentence).toContain("without following actedOnBehalfOf delegations");
    expect(sentence).toContain(" OR ");
  });

  it("creates valid starter checks for every check kind", () => {
    for (const kind of RULE_CHECK_KINDS) {
      const draft = createBlankRuleDraft([]);
      draft.must = [createDefaultCheck(kind)];
      const res = validateRulePayload(draft);
      expect(res.ok, `default ${kind} check should pass validateRulePayload`).toBe(true);
    }
  });

  it("picks the next unused GOV-NNN code with gap-filling and case-insensitive dedupe", () => {
    const existing = buildDefaultGovernanceRules().map((r) => r.code);
    const draft = createBlankRuleDraft(existing);
    expect(draft.code).toBe("GOV-007");
    expect(draft.status).toBe("draft");
    expect(validateRulePayload(draft).ok).toBe(true);

    expect(createBlankRuleDraft(["gov-001", "GOV-003"]).code).toBe("GOV-002");
  });

  it("formats optional maxCount, role, mustPrecedeTarget=false, and empty clauses", () => {
    const sentence = formatRuleSentence({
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
            role: "author",
            minCount: 1,
            maxCount: 2,
          },
        },
        {
          kind: "lineage_reaches",
          params: {
            direction: "downstream",
            targetTypes: ["CommitActivity"],
            minCount: 1,
            maxCount: 5,
          },
        },
        {
          kind: "actor_role_required",
          params: {
            activityType: "ReleaseApproval",
            requiredRole: "QA",
            mustPrecedeTarget: false,
          },
        },
      ],
    });
    expect(sentence).toContain('between 1 and 2 outgoing prov:used link(s) to Issue (role "author")');
    expect(sentence).toContain("between 1 and 5 CommitActivity node(s)");
    expect(sentence).toContain('include an upstream ReleaseApproval performed by role "QA"');
    expect(sentence).not.toContain("completed before the target starts");

    expect(
      formatRuleSentence({
        target: "Issue",
        where: [],
        matchMode: "all",
        must: [],
      }),
    ).toContain("define at least one check");
  });

  it("parses and formats scalar and comma-separated filter values", () => {
    expect(parseFilterValueInput("true", "eq")).toBe(true);
    expect(parseFilterValueInput("false", "eq")).toBe(false);
    expect(parseFilterValueInput("42", "eq")).toBe(42);
    expect(parseFilterValueInput("null", "eq")).toBe(null);
    expect(parseFilterValueInput("merged", "eq")).toBe("merged");
    expect(parseFilterValueInput("open, merged, 3", "in")).toEqual(["open", "merged", 3]);
    expect(formatFilterValueInput(["open", "merged"], "in")).toBe("open, merged");
    expect(formatFilterValueInput(true, "eq")).toBe("true");
  });
});
