import type { RuleCheckKind, RuleSeverity, RuleStatus } from "./provTypes";

export interface RuleFilterSpec {
  field: string;
  op: "eq" | "neq" | "includes" | "in";
  value: unknown;
}

export interface RuleCheckSpec {
  kind: RuleCheckKind;
  params: Record<string, unknown>;
}

export interface GovernanceRuleSpec {
  code: string;
  name: string;
  category: string;
  description: string;
  severity: RuleSeverity;
  status: RuleStatus;
  version: number;
  target: string;
  where: RuleFilterSpec[];
  matchMode: "all" | "any";
  must: RuleCheckSpec[];
}

/** Built-in declarative governance rules GOV-001 through GOV-006 (REQ-003). */
export function buildDefaultGovernanceRules(): GovernanceRuleSpec[] {
  return [
    {
      code: "GOV-001",
      name: "Untracked Production Code",
      category: "Traceability",
      description:
        "Every CommitActivity touching production code must reference an Issue, Bug, or Requirement via prov:used.",
      severity: "high",
      status: "active",
      version: 1,
      target: "CommitActivity",
      where: [{ field: "categories", op: "includes", value: "code" }],
      matchMode: "all",
      must: [
        {
          kind: "direct_relation",
          params: {
            relation: "used",
            direction: "outgoing",
            targetTypes: ["Issue", "Bug", "Requirement"],
            minCount: 1,
          },
        },
      ],
    },
    {
      code: "GOV-002",
      name: "Unimplemented Specification",
      category: "Traceability",
      description:
        "Every approved Requirement must trace downstream to at least one CommitActivity touching code.",
      severity: "medium",
      status: "active",
      version: 1,
      target: "Requirement",
      where: [{ field: "status", op: "eq", value: "Approved" }],
      matchMode: "all",
      must: [
        {
          kind: "lineage_reaches",
          params: {
            direction: "downstream",
            targetTypes: ["CommitActivity"],
            where: [{ field: "categories", op: "includes", value: "code" }],
            minCount: 1,
          },
        },
      ],
    },
    {
      code: "GOV-003",
      name: "Missing Test Coverage",
      category: "Verification",
      description:
        "Every Requirement with implementing code commits must also trace downstream to at least one CommitActivity touching tests.",
      severity: "medium",
      status: "active",
      version: 1,
      target: "Requirement",
      where: [{ field: "hasCodeCommits", op: "eq", value: true }],
      matchMode: "all",
      must: [
        {
          kind: "lineage_reaches",
          params: {
            direction: "downstream",
            targetTypes: ["CommitActivity"],
            where: [{ field: "categories", op: "includes", value: "tests" }],
            minCount: 1,
          },
        },
      ],
    },
    {
      code: "GOV-004",
      name: "Four-Eyes Review (AI-Aware)",
      category: "Segregation of Duties",
      description:
        "Every merged PullRequest must be reviewed by at least one agent distinct from its authors, following prov:actedOnBehalfOf delegations across Git aliases and AI agents.",
      severity: "high",
      status: "active",
      version: 1,
      target: "PullRequest",
      where: [{ field: "state", op: "eq", value: "merged" }],
      matchMode: "all",
      must: [
        {
          kind: "segregation_of_duties",
          params: {
            roleA: "reviewer",
            excludeRole: "author",
            followDelegation: true,
            minDistinct: 1,
          },
        },
      ],
    },
    {
      code: "GOV-005",
      name: "Verified Before Production Deploy",
      category: "Release Gate",
      description:
        "Every production DeploymentActivity must trace to passing FormalVerification evidence completed before deployment started.",
      severity: "high",
      status: "active",
      version: 1,
      target: "DeploymentActivity",
      where: [{ field: "envTier", op: "eq", value: "production" }],
      matchMode: "all",
      must: [
        {
          kind: "lineage_reaches",
          params: {
            direction: "upstream",
            targetTypes: ["VerificationEvidence"],
            where: [{ field: "result", op: "eq", value: "pass" }],
            minCount: 1,
          },
        },
        {
          kind: "temporal_order",
          params: {
            upstreamType: "FormalVerification",
            where: [{ field: "result", op: "eq", value: "pass" }],
            relation: "ended_before_target_started",
          },
        },
      ],
    },
    {
      code: "GOV-006",
      name: "QA Release Sign-off for Production",
      category: "Release Gate",
      description:
        "Every production DeploymentActivity must have an associated ReleaseApproval performed by an agent holding role QA before deployment.",
      severity: "high",
      status: "active",
      version: 1,
      target: "DeploymentActivity",
      where: [{ field: "envTier", op: "eq", value: "production" }],
      matchMode: "all",
      must: [
        {
          kind: "actor_role_required",
          params: {
            activityType: "ReleaseApproval",
            requiredRole: "QA",
            mustPrecedeTarget: true,
          },
        },
      ],
    },
  ];
}
