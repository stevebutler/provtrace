import { v } from "convex/values";

export const ENTITY_TYPES = [
  "Issue",
  "Bug",
  "Requirement",
  "PullRequest",
  "ReleaseCandidate",
  "VerificationEvidence",
  "Environment",
] as const;

export type EntityType = (typeof ENTITY_TYPES)[number];

export const ACTIVITY_TYPES = [
  "IssueReport",
  "IssueResolution",
  "SpecAuthoring",
  "CommitActivity",
  "PullRequestReview",
  "FormalVerification",
  "ReleaseApproval",
  "DeploymentActivity",
  "RuleRevision",
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const AGENT_TYPES = ["Person", "SoftwareAgent"] as const;
export type AgentType = (typeof AGENT_TYPES)[number];

export const PROV_RELATION_TYPES = [
  "wasDerivedFrom",
  "wasRevisionOf",
  "hadMember",
  "wasGeneratedBy",
  "wasInvalidatedBy",
  "used",
  "wasAttributedTo",
  "wasAssociatedWith",
  "wasInformedBy",
  "actedOnBehalfOf",
] as const;

export type ProvRelationType = (typeof PROV_RELATION_TYPES)[number];

export const RULE_SEVERITIES = ["high", "medium", "low"] as const;
export type RuleSeverity = (typeof RULE_SEVERITIES)[number];

export const RULE_STATUSES = ["draft", "active", "disabled"] as const;
export type RuleStatus = (typeof RULE_STATUSES)[number];

export const RULE_REVISION_ACTIONS = [
  "created",
  "updated",
  "status_changed",
  "deleted",
] as const;
export type RuleRevisionAction = (typeof RULE_REVISION_ACTIONS)[number];

export const RULE_CHECK_KINDS = [
  "direct_relation",
  "lineage_reaches",
  "segregation_of_duties",
  "actor_role_required",
  "temporal_order",
] as const;

export type RuleCheckKind = (typeof RULE_CHECK_KINDS)[number];

export const entityTypeValidator = v.union(
  v.literal("Issue"),
  v.literal("Bug"),
  v.literal("Requirement"),
  v.literal("PullRequest"),
  v.literal("ReleaseCandidate"),
  v.literal("VerificationEvidence"),
  v.literal("Environment"),
);

export const activityTypeValidator = v.union(
  v.literal("IssueReport"),
  v.literal("IssueResolution"),
  v.literal("SpecAuthoring"),
  v.literal("CommitActivity"),
  v.literal("PullRequestReview"),
  v.literal("FormalVerification"),
  v.literal("ReleaseApproval"),
  v.literal("DeploymentActivity"),
  v.literal("RuleRevision"),
);

export const agentTypeValidator = v.union(
  v.literal("Person"),
  v.literal("SoftwareAgent"),
);

export const provRelationTypeValidator = v.union(
  v.literal("wasDerivedFrom"),
  v.literal("wasRevisionOf"),
  v.literal("hadMember"),
  v.literal("wasGeneratedBy"),
  v.literal("wasInvalidatedBy"),
  v.literal("used"),
  v.literal("wasAttributedTo"),
  v.literal("wasAssociatedWith"),
  v.literal("wasInformedBy"),
  v.literal("actedOnBehalfOf"),
);

export const ruleSeverityValidator = v.union(
  v.literal("high"),
  v.literal("medium"),
  v.literal("low"),
);

export const ruleStatusValidator = v.union(
  v.literal("draft"),
  v.literal("active"),
  v.literal("disabled"),
);

export const ruleRevisionActionValidator = v.union(
  v.literal("created"),
  v.literal("updated"),
  v.literal("status_changed"),
  v.literal("deleted"),
);

export const ruleFilterValidator = v.object({
  field: v.string(),
  op: v.union(
    v.literal("eq"),
    v.literal("neq"),
    v.literal("includes"),
    v.literal("in"),
  ),
  value: v.any(),
});

export const ruleCheckValidator = v.object({
  kind: v.union(
    v.literal("direct_relation"),
    v.literal("lineage_reaches"),
    v.literal("segregation_of_duties"),
    v.literal("actor_role_required"),
    v.literal("temporal_order"),
  ),
  params: v.record(v.string(), v.any()),
});

export interface SeedEntity {
  nodeId: string;
  entityType: EntityType;
  label: string;
  source: string;
  createdAt?: string;
  attributes: Record<string, unknown>;
}

export interface SeedActivity {
  nodeId: string;
  activityType: ActivityType;
  label: string;
  source: string;
  startedAt?: string;
  endedAt?: string;
  attributes: Record<string, unknown>;
}

export interface SeedAgent {
  nodeId: string;
  agentType: AgentType;
  label: string;
  attributes: Record<string, unknown>;
}

export interface SeedRelation {
  relationType: ProvRelationType;
  subjectId: string;
  objectId: string;
  role?: string;
  attributes: Record<string, unknown>;
}

export interface SeedWorkspaceBundle {
  workspace: {
    slug: string;
    name: string;
    description: string;
    isPublicShowcase: boolean;
  };
  entities: SeedEntity[];
  activities: SeedActivity[];
  agents: SeedAgent[];
  relations: SeedRelation[];
}
