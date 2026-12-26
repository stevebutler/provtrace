import type {
  ActivityType,
  AgentType,
  EntityType,
  ProvRelationType,
} from "./provTypes";

export const ONTOLOGY_PREFIXES = {
  pt: "https://stevebutler.github.io/provtrace/ns#",
  prov: "http://www.w3.org/ns/prov#",
  sdio: "https://doi.org/10.5281/zenodo.21776319#",
  dcterms: "http://purl.org/dc/terms/",
  rdfs: "http://www.w3.org/2000/01/rdf-schema#",
  xsd: "http://www.w3.org/2001/XMLSchema#",
} as const;

export type OntologyPrefix = keyof typeof ONTOLOGY_PREFIXES;

export const ENTITY_ONTOLOGY_MAP: Record<EntityType, readonly string[]> = {
  Requirement: ["pt:Requirement", "prov:Entity"],
  Issue: ["pt:Issue", "prov:Entity", "sdio:Issue"],
  PullRequest: ["pt:PullRequest", "prov:Entity", "sdio:ChangeRequest"],
  ReleaseCandidate: ["pt:ReleaseCandidate", "prov:Entity", "sdio:Release"],
  VerificationEvidence: ["pt:VerificationEvidence", "prov:Entity", "sdio:JobArtifact"],
  Environment: ["pt:Environment", "prov:Entity", "sdio:Environment"],
};

export const ACTIVITY_ONTOLOGY_MAP: Record<ActivityType, readonly string[]> = {
  CommitActivity: ["pt:CommitActivity", "prov:Activity", "sdio:Commit"],
  PullRequestReview: ["pt:PullRequestReview", "prov:Activity", "sdio:Review"],
  FormalVerification: ["pt:FormalVerification", "prov:Activity", "sdio:PipelineRun"],
  DeploymentActivity: ["pt:DeploymentActivity", "prov:Activity", "sdio:Deployment"],
  ReleaseApproval: ["pt:ReleaseApproval", "prov:Activity", "sdio:Event"],
  RuleRevision: ["pt:RuleRevision", "prov:Activity", "sdio:Event"],
  IssueReport: ["pt:IssueReport", "prov:Activity", "sdio:Event"],
  IssueResolution: ["pt:IssueResolution", "prov:Activity", "sdio:Event"],
  SpecAuthoring: ["pt:SpecAuthoring", "prov:Activity", "sdio:Event"],
};

export const AGENT_ONTOLOGY_MAP: Record<AgentType, readonly string[]> = {
  Person: ["pt:Person", "prov:Person", "sdio:Agent"],
  SoftwareAgent: ["pt:SoftwareAgent", "prov:SoftwareAgent", "sdio:Agent"],
};

export const ROLE_ONTOLOGY_MAP: Record<string, string> = {
  "provtrace:samePersonIdentity": "pt:samePersonIdentity",
  "provtrace:promptedBy": "pt:promptedBy",
  "provtrace:specifiedFromIssue": "pt:specifiedFromIssue",
  "provtrace:tracksRequirement": "pt:tracksRequirement",
  author: "pt:authorRole",
  reviewer: "pt:reviewerRole",
  QA: "pt:qaApproverRole",
};

export interface OntologyNodeRef {
  kind: "entity" | "activity" | "agent";
  subType: string;
  attributes?: Record<string, unknown>;
}

export interface OntologyRelationRef {
  relationType: ProvRelationType;
  subjectId: string;
  objectId: string;
  role?: string;
}

export interface DerivedDomainRelation {
  predicate: string;
  subjectId: string;
  objectId: string;
}

function hasOwnKey(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Returns ordered ontology compact URIs ([pt:*, prov:*, sdio:*]) for a node. */
export function getNodeOntologyTypes(
  kind: "entity" | "activity" | "agent",
  subType: string,
): string[] {
  if (kind === "entity" && hasOwnKey(ENTITY_ONTOLOGY_MAP, subType)) {
    return [...ENTITY_ONTOLOGY_MAP[subType as EntityType]];
  }
  if (kind === "activity" && hasOwnKey(ACTIVITY_ONTOLOGY_MAP, subType)) {
    return [...ACTIVITY_ONTOLOGY_MAP[subType as ActivityType]];
  }
  if (kind === "agent" && hasOwnKey(AGENT_ONTOLOGY_MAP, subType)) {
    return [...AGENT_ONTOLOGY_MAP[subType as AgentType]];
  }
  if (kind === "activity") return ["prov:Activity"];
  if (kind === "agent") return ["prov:Agent"];
  return ["prov:Entity"];
}

/** Maps a known relation role string to its pt:* prov:Role compact URI. */
export function getRoleCompactUri(role: string | undefined): string | null {
  if (!role) return null;
  return hasOwnKey(ROLE_ONTOLOGY_MAP, role) ? ROLE_ONTOLOGY_MAP[role] : null;
}

/**
 * Derives SDIO/OFTKG and pt:* domain triples implied by a W3C PROV relation,
 * respecting SDIO's declared rdfs:domain and rdfs:range definitions (REQ-016, REQ-017).
 */
export function getDerivedDomainRelations(
  relation: OntologyRelationRef,
  subject: OntologyNodeRef | undefined,
  object: OntologyNodeRef | undefined,
): DerivedDomainRelation[] {
  if (!subject || !object) return [];
  const out: DerivedDomainRelation[] = [];
  const { relationType, subjectId, objectId, role } = relation;

  if (
    relationType === "used" &&
    subject.subType === "CommitActivity" &&
    object.subType === "Issue"
  ) {
    out.push({ predicate: "sdio:referencesIssue", subjectId, objectId });
  }

  if (
    (relationType === "wasDerivedFrom" || relationType === "used") &&
    subject.subType === "PullRequest" &&
    object.subType === "Issue"
  ) {
    out.push({ predicate: "sdio:linkedIssue", subjectId, objectId });
  }

  if (
    (relationType === "hadMember" || relationType === "wasGeneratedBy") &&
    subject.subType === "PullRequest" &&
    object.subType === "CommitActivity"
  ) {
    out.push({ predicate: "sdio:involvesCommit", subjectId, objectId });
  }

  if (
    relationType === "wasInvalidatedBy" &&
    subject.subType === "PullRequest" &&
    object.subType === "PullRequestReview"
  ) {
    out.push({ predicate: "sdio:hasReview", subjectId, objectId });
    out.push({ predicate: "sdio:reviewOf", subjectId: objectId, objectId: subjectId });
  }

  if (
    relationType === "used" &&
    subject.subType === "PullRequestReview" &&
    object.subType === "PullRequest"
  ) {
    out.push({ predicate: "sdio:reviewOf", subjectId, objectId });
    out.push({ predicate: "sdio:hasReview", subjectId: objectId, objectId: subjectId });
  }

  // sdio:authoredBy domain is (ChangeRequest | Comment | Commit | Issue | Release)
  if (
    relationType === "wasAssociatedWith" &&
    subject.subType === "CommitActivity" &&
    object.kind === "agent" &&
    role === "author"
  ) {
    out.push({ predicate: "sdio:authoredBy", subjectId, objectId });
  }

  if (
    relationType === "wasAttributedTo" &&
    (subject.subType === "PullRequest" ||
      subject.subType === "Issue" ||
      subject.subType === "ReleaseCandidate") &&
    object.kind === "agent" &&
    (!role || role === "author")
  ) {
    out.push({ predicate: "sdio:authoredBy", subjectId, objectId });
  }

  // sdio:approvedBy domain is strictly sdio:Review (PullRequestReview only, never ReleaseApproval)
  if (
    relationType === "wasAssociatedWith" &&
    subject.subType === "PullRequestReview" &&
    object.kind === "agent"
  ) {
    const verdict =
      typeof subject.attributes?.verdict === "string"
        ? subject.attributes.verdict.toLowerCase()
        : undefined;
    if (verdict === "approved" || (!verdict && role === "reviewer")) {
      out.push({ predicate: "sdio:approvedBy", subjectId, objectId });
    }
  }

  if (
    relationType === "used" &&
    subject.subType === "DeploymentActivity" &&
    object.subType === "Environment"
  ) {
    out.push({ predicate: "sdio:deploysToEnvironment", subjectId, objectId });
  }

  if (
    relationType === "wasAssociatedWith" &&
    subject.subType === "DeploymentActivity" &&
    object.kind === "agent"
  ) {
    out.push({ predicate: "sdio:deployedBy", subjectId, objectId });
  }

  if (
    relationType === "hadMember" &&
    subject.subType === "ReleaseCandidate" &&
    object.subType === "CommitActivity"
  ) {
    out.push({ predicate: "sdio:releasedCommit", subjectId, objectId });
  }

  if (
    relationType === "used" &&
    subject.subType === "FormalVerification" &&
    object.subType === "ReleaseCandidate"
  ) {
    out.push({ predicate: "pt:verifiesRelease", subjectId, objectId });
  }

  if (
    relationType === "used" &&
    subject.subType === "ReleaseApproval" &&
    object.subType === "ReleaseCandidate"
  ) {
    out.push({ predicate: "pt:approvesRelease", subjectId, objectId });
  }

  return out;
}

/** Returns deduplicated compact URIs for an edge (prov:*, derived sdio:* or pt:*, and mapped role). */
export function getEdgeOntologyCompactUris(
  relation: OntologyRelationRef,
  subject: OntologyNodeRef | undefined,
  object: OntologyNodeRef | undefined,
): string[] {
  const uris = new Set<string>([`prov:${relation.relationType}`]);
  for (const d of getDerivedDomainRelations(relation, subject, object)) {
    uris.add(d.predicate);
  }
  const roleUri = getRoleCompactUri(relation.role);
  if (roleUri) {
    uris.add(roleUri);
  }
  return [...uris];
}

/** Expands a prefixed compact URI (pt:, prov:, sdio:, dcterms:, rdfs:, xsd:) to its full IRI. */
export function expandCompactUri(compactUri: string): string {
  const colonIdx = compactUri.indexOf(":");
  if (colonIdx <= 0) return compactUri;
  const prefix = compactUri.slice(0, colonIdx);
  if (!hasOwnKey(ONTOLOGY_PREFIXES, prefix)) return compactUri;
  const local = compactUri.slice(colonIdx + 1);
  return `${ONTOLOGY_PREFIXES[prefix as OntologyPrefix]}${local}`;
}
