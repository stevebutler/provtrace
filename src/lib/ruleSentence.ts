import type { Id } from "../../convex/_generated/dataModel";
import type { RuleCheckSpec, RuleFilterSpec } from "../../convex/lib/defaultRules";
import type { RuleCheckKind } from "../../convex/lib/provTypes";
import type { RulePayloadInput } from "../../convex/lib/ruleValidation";

export interface EditableRuleDraft extends RulePayloadInput {
  _id?: Id<"governanceRules">;
  version?: number;
  updatedAt?: string;
}

/** Formats a single `where` filter clause in plain English. */
export function formatFilterClause(filter: RuleFilterSpec): string {
  const valueText =
    filter.op === "in" && Array.isArray(filter.value)
      ? `[${filter.value.map((item) => JSON.stringify(item)).join(", ")}]`
      : JSON.stringify(filter.value);

  switch (filter.op) {
    case "eq":
      return `${filter.field} equals ${valueText}`;
    case "neq":
      return `${filter.field} does not equal ${valueText}`;
    case "includes":
      return `${filter.field} includes ${valueText}`;
    case "in":
      return `${filter.field} is in ${valueText}`;
    default:
      return `${filter.field} ${String(filter.op)} ${valueText}`;
  }
}

/** Formats a single `must` check block in plain English (REQ-009). */
export function formatCheckClause(check: RuleCheckSpec): string {
  const params = check.params;

  switch (check.kind) {
    case "direct_relation": {
      const relation = String(params.relation ?? "used");
      const direction = params.direction === "incoming" ? "incoming" : "outgoing";
      const targetTypes =
        Array.isArray(params.targetTypes) && params.targetTypes.length > 0
          ? params.targetTypes.join(" or ")
          : "any node";
      const minCount = typeof params.minCount === "number" ? params.minCount : 1;
      const maxCount = typeof params.maxCount === "number" ? params.maxCount : null;
      const roleText =
        typeof params.role === "string" && params.role.trim().length > 0
          ? ` (role "${params.role.trim()}")`
          : "";
      const boundText =
        maxCount !== null
          ? `between ${minCount} and ${maxCount}`
          : `at least ${minCount}`;
      return `have ${boundText} ${direction} prov:${relation} link(s) to ${targetTypes}${roleText}`;
    }

    case "lineage_reaches": {
      const direction = params.direction === "upstream" ? "upstream" : "downstream";
      const targetTypes =
        Array.isArray(params.targetTypes) && params.targetTypes.length > 0
          ? params.targetTypes.join(" or ")
          : "any node";
      const minCount = typeof params.minCount === "number" ? params.minCount : 1;
      const maxCount = typeof params.maxCount === "number" ? params.maxCount : null;
      const filters = Array.isArray(params.where)
        ? (params.where as RuleFilterSpec[])
        : [];
      const whereText =
        filters.length > 0
          ? ` where ${filters.map(formatFilterClause).join(" and ")}`
          : "";
      const boundText =
        maxCount !== null
          ? `between ${minCount} and ${maxCount}`
          : `at least ${minCount}`;
      return `trace ${direction} to ${boundText} ${targetTypes} node(s)${whereText}`;
    }

    case "segregation_of_duties": {
      const roleA = String(params.roleA ?? "reviewer");
      const excludeRole = String(params.excludeRole ?? "author");
      const minDistinct = typeof params.minDistinct === "number" ? params.minDistinct : 1;
      const delegationText =
        params.followDelegation === false
          ? "without following actedOnBehalfOf delegations"
          : "following actedOnBehalfOf delegations (Git aliases & AI agents)";
      return `have at least ${minDistinct} "${roleA}" actor(s) distinct from "${excludeRole}", ${delegationText}`;
    }

    case "actor_role_required": {
      const activityType = String(params.activityType ?? "ReleaseApproval");
      const requiredRole = String(params.requiredRole ?? "QA");
      const timingText =
        params.mustPrecedeTarget === true ? " completed before the target starts" : "";
      return `include an upstream ${activityType} performed by role "${requiredRole}"${timingText}`;
    }

    case "temporal_order": {
      const upstreamType = String(params.upstreamType ?? "FormalVerification");
      const filters = Array.isArray(params.where)
        ? (params.where as RuleFilterSpec[])
        : [];
      const whereText =
        filters.length > 0
          ? ` where ${filters.map(formatFilterClause).join(" and ")}`
          : "";
      return `have an upstream ${upstreamType}${whereText} that ended before the target started`;
    }

    default:
      return `satisfy ${String(check.kind)}`;
  }
}

/** Generates a full plain-English summary sentence for a governance rule (REQ-009). */
export function formatRuleSentence(
  rule: Pick<RulePayloadInput, "target" | "where" | "matchMode" | "must">,
): string {
  const filterPart =
    rule.where.length > 0
      ? ` where ${rule.where.map(formatFilterClause).join(" and ")}`
      : "";
  const joiner = rule.matchMode === "any" ? " OR " : " AND ";
  const checkPart =
    rule.must.length > 0
      ? rule.must.map(formatCheckClause).join(joiner)
      : "define at least one check";
  return `For every ${rule.target}${filterPart}, it must ${checkPart}.`;
}

/** Returns valid starter parameters for each of the 5 declarative check kinds. */
export function createDefaultCheck(kind: RuleCheckKind): RuleCheckSpec {
  switch (kind) {
    case "direct_relation":
      return {
        kind: "direct_relation",
        params: {
          relation: "used",
          direction: "outgoing",
          targetTypes: ["Issue", "Bug", "Requirement"],
          minCount: 1,
        },
      };
    case "lineage_reaches":
      return {
        kind: "lineage_reaches",
        params: {
          direction: "downstream",
          targetTypes: ["CommitActivity"],
          where: [],
          minCount: 1,
        },
      };
    case "segregation_of_duties":
      return {
        kind: "segregation_of_duties",
        params: {
          roleA: "reviewer",
          excludeRole: "author",
          followDelegation: true,
          minDistinct: 1,
        },
      };
    case "actor_role_required":
      return {
        kind: "actor_role_required",
        params: {
          activityType: "ReleaseApproval",
          requiredRole: "QA",
          mustPrecedeTarget: true,
        },
      };
    case "temporal_order":
      return {
        kind: "temporal_order",
        params: {
          upstreamType: "FormalVerification",
          where: [{ field: "result", op: "eq", value: "pass" }],
          relation: "ended_before_target_started",
        },
      };
  }
}

/** Builds a new blank draft rule using the next unused GOV-NNN code. */
export function createBlankRuleDraft(
  existingCodes: ReadonlyArray<string>,
): EditableRuleDraft {
  const taken = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  let num = 1;
  while (taken.has(`GOV-${String(num).padStart(3, "0")}`)) {
    num++;
  }
  return {
    code: `GOV-${String(num).padStart(3, "0")}`,
    name: "New Governance Rule",
    category: "Traceability",
    description: "Describe the provenance invariant this rule enforces.",
    severity: "medium",
    status: "draft",
    target: "CommitActivity",
    where: [],
    matchMode: "all",
    must: [createDefaultCheck("direct_relation")],
    changeNote: "",
  };
}

/** Formats a stored filter value for text input editing. */
export function formatFilterValueInput(
  value: unknown,
  op: RuleFilterSpec["op"],
): string {
  if (op === "in" && Array.isArray(value)) {
    return value.map((item) => String(item)).join(", ");
  }
  if (value === null || value === undefined) return "";
  return String(value);
}

function parseScalarInput(token: string): string | number | boolean | null {
  const trimmed = token.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  if (trimmed !== "" && /^-?\d+(\.\d+)?$/.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) return parsed;
  }
  return trimmed;
}

/** Parses a filter value text input into typed scalar or array values for validation. */
export function parseFilterValueInput(
  raw: string,
  op: RuleFilterSpec["op"],
): unknown {
  if (op === "in") {
    return raw
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
      .map(parseScalarInput);
  }
  return parseScalarInput(raw);
}
